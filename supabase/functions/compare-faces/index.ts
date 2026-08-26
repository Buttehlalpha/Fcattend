// Supabase Edge Function — runs on Supabase's servers (Deno), not in the
// browser, so it's the one safe place for the LOVABLE_API_KEY secret to
// live. The client calls this via supabase.functions.invoke("compare-faces",
// { body: { enrolled, selfie } }); Supabase automatically verifies the
// caller's auth token before this code runs (see config.toml verify_jwt).

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { enrolled, selfie } = await req.json();
    if (typeof enrolled !== "string" || typeof selfie !== "string") {
      return new Response(JSON.stringify({ error: "Missing enrolled or selfie image." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const key = Deno.env.get("LOVABLE_API_KEY");
    if (!key) {
      return new Response(JSON.stringify({ error: "Face verification is unavailable right now." }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const r = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", "Lovable-API-Key": key },
      body: JSON.stringify({
        model: "google/gemini-3.5-flash",
        messages: [
          {
            role: "system",
            content:
              'You are a face verification engine for a university attendance system. You receive two photos: IMAGE 1 is the student\'s enrolled reference face, IMAGE 2 is a live selfie taken at the lecture hall. Decide if they are the same person. Reply ONLY with compact JSON: {"match": boolean, "score": 0-100, "reason": "short"}. score = confidence that it is the same person. If IMAGE 2 contains no clearly visible human face, or shows a photo of a screen/printed photo, set match=false and explain briefly.',
          },
          {
            role: "user",
            content: [
              { type: "text", text: "IMAGE 1 — enrolled reference face:" },
              { type: "image_url", image_url: { url: enrolled } },
              { type: "text", text: "IMAGE 2 — live selfie now:" },
              { type: "image_url", image_url: { url: selfie } },
              { type: "text", text: "Return the JSON verdict." },
            ],
          },
        ],
      }),
    });

    if (r.status === 429) {
      return new Response(JSON.stringify({ error: "Face check is busy. Please try again in a moment." }), {
        status: 429,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (r.status === 402) {
      return new Response(
        JSON.stringify({ error: "Face verification quota exhausted. Contact the administrator." }),
        { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    if (!r.ok) {
      return new Response(JSON.stringify({ error: "Face verification failed. Please try again." }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const j = await r.json();
    const raw: string = j?.choices?.[0]?.message?.content ?? "";
    const m = raw.match(/\{[\s\S]*\}/);
    if (!m) {
      return new Response(
        JSON.stringify({ error: "Face verification was inconclusive. Try again in better lighting." }),
        { status: 422, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    const parsed = JSON.parse(m[0]);
    const score = Math.max(0, Math.min(100, Math.round(Number(parsed.score ?? 0))));
    const match = Boolean(parsed.match) && score >= 70;

    return new Response(JSON.stringify({ match, score, reason: String(parsed.reason ?? "") }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unexpected error." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
