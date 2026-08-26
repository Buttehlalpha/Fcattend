import { supabase } from "@/integrations/supabase/client";

type FaceCheck = { match: boolean; score: number; reason: string };

/**
 * Calls the compare-faces Supabase Edge Function, which holds the AI API
 * key server-side (it can never live in this client bundle).
 */
async function compareFaces(enrolled: string, selfie: string): Promise<FaceCheck> {
  const { data, error } = await supabase.functions.invoke("compare-faces", {
    body: { enrolled, selfie },
  });
  if (error) {
    throw new Error(
      (error as any)?.context?.error ?? error.message ?? "Face verification failed. Please try again.",
    );
  }
  if (data?.error) throw new Error(data.error);
  return data as FaceCheck;
}

async function currentUserId(): Promise<string> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in.");
  return user.id;
}

/** Whether the signed-in user has enrolled a face photo. */
export async function getFaceStatus() {
  const userId = await currentUserId();
  const { data } = await supabase
    .from("face_enrollments")
    .select("user_id, updated_at")
    .eq("user_id", userId)
    .maybeSingle();
  return { enrolled: !!data, updatedAt: data?.updated_at ?? null };
}

/** Store / replace the signed-in user's reference face photo (validated by AI first). */
export async function enrollFace(input: { image: string }) {
  if (!input?.image?.startsWith("data:image/")) throw new Error("Invalid photo.");
  if (input.image.length > 3_000_000) throw new Error("Photo too large.");
  const userId = await currentUserId();

  // Sanity check: the photo must contain exactly one clear face (self-comparison)
  const check = await compareFaces(input.image, input.image);
  if (!check.match) {
    throw new Error("No clear face detected. Face the camera in good lighting and retake.");
  }
  const { error } = await supabase
    .from("face_enrollments")
    .upsert({ user_id: userId, image_base64: input.image }, { onConflict: "user_id" });
  if (error) throw new Error(error.message);
  return { ok: true };
}

/**
 * Verify the live selfie against the enrolled face, then record attendance.
 * mark_attendance_for is a SECURITY DEFINER Postgres function, so it's safe
 * to call from the regular (non-admin) client — it enforces its own checks
 * server-side regardless of who calls it.
 */
export async function markAttendanceWithFace(input: {
  token: string;
  selfie: string;
  deviceHash: string;
  lat: number | null;
  lon: number | null;
}) {
  if (!input?.token?.trim()) throw new Error("Missing code.");
  if (!input?.selfie?.startsWith("data:image/")) throw new Error("Missing selfie.");
  const userId = await currentUserId();

  const { data: face } = await supabase
    .from("face_enrollments")
    .select("image_base64")
    .eq("user_id", userId)
    .maybeSingle();

  if (!face?.image_base64) {
    throw new Error("Enrol your face first, then sign in to the lecture.");
  }

  const check = await compareFaces(face.image_base64, input.selfie);
  if (!check.match) {
    throw new Error(
      `Face did not match your enrolled photo (${check.score}% confidence). ${check.reason}`.trim(),
    );
  }

  const { data: result, error } = await supabase.rpc("mark_attendance_for", {
    _uid: userId,
    _token: input.token.trim(),
    _lat: input.lat as number,
    _lon: input.lon as number,
    _device_hash: input.deviceHash,
    _face_verified: true,
    _face_score: check.score,
  });
  if (error) throw new Error(error.message);

  const course = (result ?? {}) as { code?: string; title?: string };
  return { ...course, faceScore: check.score };
}
