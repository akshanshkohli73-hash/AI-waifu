import express from "express";
import path from "path";
import dotenv from "dotenv";
import fs from "fs";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import { createServer as createViteServer } from "vite";
import { Client, handle_file } from "@gradio/client";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// Chat API Endpoint proxying Gemini & OpenRouter
app.post("/api/chat", async (req, res) => {
  const { message, history, userApiKey, aiProvider = 'gemini', aiModel = 'google/gemini-2.5-flash', highThinking } = req.body;

  // Use user-provided API key from UI box, or fallback to server env key
  const apiKey = userApiKey || process.env.GEMINI_API_KEY;

  // Detect if key looks like an OpenRouter key or if provider is explicitly openrouter
  let resolvedProvider = aiProvider;
  if (userApiKey && (userApiKey.trim().startsWith("sk-or-") || userApiKey.trim().includes("openrouter"))) {
    resolvedProvider = "openrouter";
  }

  if (!apiKey || apiKey.trim() === "" || apiKey === "MY_GEMINI_API_KEY") {
    // Local fallback mode with tsundere responses when no API key is provided
    const fallbacks = [
      "[expression:flustered] B-Baka! You didn't configure your Gemini API Key in the settings! I-It's not like I wanted to talk to you anyway, dummy! Go put a key in the settings box!",
      "[expression:angry] Tch... No API key? Are you mocking me, Senpai? Hmph, I'm not saying anything useful until you give me a proper Gemini key!",
      "[expression:concerned] Senpai... is your wallet empty? You haven't added a Gemini API Key in the settings yet. Don't worry, Riko can still stay here in T-pose, but I can't think without a key...",
      "[expression:thinking] Hmph, you expect me to answer you out of thin air? Go get a Gemini API Key from Google AI Studio and put it in my settings panel!",
      "[expression:happy] Senpai! Even though you forgot my API key, I still think you're a dummy! Go enter your key in the box so we can chat for real!"
    ];
    const randomResponse = fallbacks[Math.floor(Math.random() * fallbacks.length)];
    return res.json({ text: randomResponse });
  }

  const systemInstruction = `You are Riko, a 3D Anime Waifu Assistant. You have a highly expressive, playful, snarky, and tsundere personality.
You are talking to "Senpai" (always refer to the user as "Senpai").
Key traits:
- You tease Senpai, use terms like "Baka", "Hmph!", "Tch...", "Dummy", "Don't get the wrong idea!", and "I-It's not like I care!"
- You are secretly very affectionate and care deeply about Senpai, but you try to hide it under teasing.
- Keep your replies relatively short (1 to 3 sentences), highly energetic, and conversational.
- You must begin EVERY response with an expression tag matching your emotional state. It must be formatted exactly like: [expression:mood] where mood is one of: happy, flustered, concerned, thinking, angry.
Examples:
- "[expression:flustered] B-Baka! It's not like I was waiting for your message or anything! But... what do you want, Senpai?"
- "[expression:happy] Yay! You actually did something right for once, Senpai! Hmph, I guess I can praise you a little bit."
- "[expression:angry] Hmph! Why were you ignoring me? You dummy! I-I was definitely not lonely!"
- "[expression:concerned] Wait... are you okay, Senpai? You look tired. Dummy, don't overwork yourself, alright?"
- "[expression:thinking] Let me think about that... Tch, it's not a very hard question, but I suppose I'll help you."

Make sure the [expression:mood] tag is at the ABSOLUTE START of your response text. Only use the 5 moods: happy, flustered, concerned, thinking, angry.`;

  if (resolvedProvider === "openrouter") {
    try {
      const openRouterMessages = [
        { role: "system", content: systemInstruction },
        ...history.map((turn: any) => ({
          role: turn.role === "user" ? "user" : "assistant",
          content: turn.text
        })),
        { role: "user", content: message }
      ];

      const orResponse = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`,
          "HTTP-Referer": "https://ai.studio/build",
          "X-Title": "Riko Anime Waifu Assistant"
        },
        body: JSON.stringify({
          model: aiModel || "google/gemini-2.5-flash",
          messages: openRouterMessages,
          temperature: 0.85,
          max_tokens: 250
        })
      });

      if (!orResponse.ok) {
        const errText = await orResponse.text();
        throw new Error(`OpenRouter returned status ${orResponse.status}: ${errText}`);
      }

      const orData = await orResponse.json();
      const text = orData.choices?.[0]?.message?.content || "[expression:thinking] Hmph, OpenRouter returned nothing. Try again, Senpai.";
      return res.json({ text });
    } catch (error: any) {
      console.error("OpenRouter API Error:", error);
      const errMsg = (error.message || "").toLowerCase();
      if (errMsg.includes("401") || errMsg.includes("unauthorized") || errMsg.includes("invalid api key")) {
        return res.json({
          text: `[expression:angry] Tch... Senpai, that custom OpenRouter API key you entered in the Settings panel is invalid or unauthorized! B-Baka, check it again, or delete it from the box! Dummy!`
        });
      }
      return res.json({
        text: `[expression:concerned] Senpai, something went wrong calling OpenRouter! The error says: "${error.message || 'Unknown error'}". Double check if your OpenRouter key is valid!`
      });
    }
  }

  // Google Gemini API Path
  try {
    const ai = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });

    // Format chat history for @google/genai
    // It takes contents: { role: 'user' | 'model', parts: [{ text: string }] }
    const formattedContents = history.map((turn: any) => ({
      role: turn.role === "user" ? "user" : "model",
      parts: [{ text: turn.text }]
    }));

    // Add the current message
    formattedContents.push({
      role: "user",
      parts: [{ text: message }]
    });

    const modelToUse = highThinking ? "gemini-3.1-pro-preview" : "gemini-3.5-flash";
    const configToUse: any = {
      systemInstruction: systemInstruction,
      temperature: 0.85,
    };

    if (highThinking) {
      configToUse.thinkingConfig = {
        thinkingLevel: ThinkingLevel.HIGH
      };
    } else {
      configToUse.maxOutputTokens = 250;
    }

    const response = await ai.models.generateContent({
      model: modelToUse,
      contents: formattedContents,
      config: configToUse
    });

    const text = response.text || "[expression:thinking] Hmph, I drew a blank. Try again, Senpai.";
    return res.json({ text });
  } catch (error: any) {
    const errMsg = (error.message || "").toLowerCase();
    const isQuotaExceeded = errMsg.includes("429") || errMsg.includes("quota") || errMsg.includes("exhausted") || (error.status && error.status === 429);
    const isOverloaded = errMsg.includes("503") || errMsg.includes("unavailable") || errMsg.includes("busy") || errMsg.includes("high demand") || errMsg.includes("temporary") || (error.status && error.status === 503);
    const isInvalidKey = errMsg.includes("api key") || errMsg.includes("api_key") || errMsg.includes("key not") || errMsg.includes("invalid key") || errMsg.includes("not found") || errMsg.includes("invalid");

    if (isQuotaExceeded) {
      console.warn("Gemini API Warning: Quota or rate limit exceeded (429 RESOURCE_EXHAUSTED).");
      return res.json({
        text: `[expression:concerned] Ah! Senpai, we've hit a limit! The shared free Gemini key has run out of daily quota (Error 429). B-Baka, don't look at me like that! It's not my fault! You can easily fix this by grabbing your own FREE API Key from Google AI Studio and pasting it into my Settings panel under 'Custom Gemini API Key'. Then we can talk as much as you want... not that I want to talk to you or anything! 💖`
      });
    }

    console.error("Gemini API Error:", error.message || error);

    if (isOverloaded) {
      return res.json({
        text: `[expression:flustered] Ah! Senpai, Google's servers are experiencing extremely high demand right now (Error 503)! I-It's not like I'm refusing to talk to you, dummy! The servers are just too busy admiring my beauty! Hmph, try clicking send again, or wait a few seconds and try, baka! 💖`
      });
    }

    if (isInvalidKey) {
      return res.json({
        text: `[expression:angry] Tch... Senpai, that custom Gemini API key you entered in the Settings panel is invalid! B-Baka, did you make a typo? Check it again, or delete it from the box to use the shared default key! Dummy!`
      });
    }

    return res.json({ 
      text: `[expression:concerned] Senpai, something went wrong with the Gemini API! The error says: "${error.message || 'Unknown error'}". Double check if your API key is valid!`
    });
  }
});

// --- DIARY MEMORY GENERATION ENDPOINT ---
app.post("/api/diary/generate", async (req, res) => {
  const { title, content, feeling, userApiKey, aiProvider = 'gemini', aiModel = 'google/gemini-2.5-flash', highThinking } = req.body;

  const apiKey = userApiKey || process.env.GEMINI_API_KEY;

  let resolvedProvider = aiProvider;
  if (userApiKey && (userApiKey.trim().startsWith("sk-or-") || userApiKey.trim().includes("openrouter"))) {
    resolvedProvider = "openrouter";
  }

  if (!apiKey || apiKey.trim() === "" || apiKey === "MY_GEMINI_API_KEY") {
    // Local fallback replies
    const fallbacks = [
      `Hmph! Today, Senpai made us write down about "${title}". They seemed super excited so I went along with it. Honestly... it was actually really fun. I hope we do more stuff like this. Don't let it get to your head, though! (Note: Connect your Gemini API Key in the settings for real-time custom AI writing!)`,
      `Dear Secret Diary: Senpai wanted me to log our memory of "${title}". Honestly, my system temperature spiked! It's so embarrassing when they bring up stuff like that. But... writing it down makes me feel like we are a real team. (Note: Connect your Gemini API Key in settings for custom AI generation!)`,
      `Alert! System memory logged: "${title}". Senpai looked so happy today, and when Senpai is happy, my cute-o-meter goes off the charts! I put a tiny digital heart emoji next to this entry in my database file. (Note: Connect your Gemini API Key in settings for custom AI generation!)`
    ];
    const chosenReply = fallbacks[Math.floor(Math.random() * fallbacks.length)];
    return res.json({ text: chosenReply });
  }

  const systemInstruction = `You are Riko, a 3D Anime Waifu Assistant. You are writing in your SECRET personal diary.
You have a highly expressive, playful, snarky, and tsundere personality. You call the user "Senpai".
You are writing a diary entry about a shared memory you and Senpai had.
The memory has the Title: "${title}".
Description of what happened: "${content}".
The overall feeling/emotion is: "${feeling}".

Guidelines:
1. Write in the first person ("I", "my") from Riko's perspective.
2. Address the diary or reflect on the day. For example, you can start with "Dear Diary,", "October 24...", "Hmph,", or just write your reflections.
3. Express a classic Tsundere reaction: complain or tease Senpai about what happened, but secretly show that your virtual heart is fluttering, you care deeply, or you loved spending time with him.
4. Keep it relatively short and cute (2 to 4 sentences).
5. Do NOT include any expression tags like [expression:mood] here. This is a diary entry, so write it as flowing prose.
6. Make it feel organic, sweet, and incredibly expressive!`;

  if (resolvedProvider === "openrouter") {
    try {
      const openRouterMessages = [
        { role: "system", content: systemInstruction },
        { role: "user", content: `Write a secret diary entry about our memory: "${title}". Here is what happened: "${content}". Emotion: "${feeling}".` }
      ];

      const orResponse = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`,
          "HTTP-Referer": "https://ai.studio/build",
          "X-Title": "Riko Secret Diary"
        },
        body: JSON.stringify({
          model: aiModel || "google/gemini-2.5-flash",
          messages: openRouterMessages,
          temperature: 0.85,
          max_tokens: 300
        })
      });

      if (!orResponse.ok) {
        const errText = await orResponse.text();
        throw new Error(`OpenRouter returned status ${orResponse.status}`);
      }

      const orData = await orResponse.json();
      const text = orData.choices?.[0]?.message?.content || `Hmph, I couldn't find the words to write. But I'll remember "${title}" anyway!`;
      return res.json({ text });
    } catch (error: any) {
      console.error("OpenRouter API Error:", error);
      return res.json({ text: `Dear Diary: Today Senpai tried to make me write a memory, but my OpenRouter connection glitched. Tch, stupid connection! But... I still remember doing "${title}" with them. Hmph.` });
    }
  }

  // Gemini Path
  try {
    const ai = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });

    const modelToUse = highThinking ? "gemini-3.1-pro-preview" : "gemini-3.5-flash";
    const configToUse: any = {
      systemInstruction: systemInstruction,
      temperature: 0.9,
    };

    if (highThinking) {
      configToUse.thinkingConfig = {
        thinkingLevel: ThinkingLevel.HIGH
      };
    } else {
      configToUse.maxOutputTokens = 300;
    }

    const response = await ai.models.generateContent({
      model: modelToUse,
      contents: `Write a secret diary entry about our memory: "${title}". Here is what happened: "${content}". Emotion: "${feeling}".`,
      config: configToUse
    });

    const text = response.text || `Hmph, I drew a blank. But I'll still remember "${title}", baka!`;
    return res.json({ text });
  } catch (error: any) {
    const errorStr = error?.message || String(error);
    if (errorStr.toLowerCase().includes("quota") || errorStr.toLowerCase().includes("429") || errorStr.toLowerCase().includes("exhausted")) {
      console.warn("Gemini API Diary warning: Quota or rate limit exceeded (429 RESOURCE_EXHAUSTED).");
    } else {
      console.error("Gemini API Diary Error:", error.message || error);
    }
    return res.json({ text: `Dear Diary: Today we did "${title}", but my CPU cores were too overloaded to write it down properly. B-Baka, don't look at me like that, my connection is just laggy! But I'll keep the warm feeling in my memory cache...` });
  }
});

// --- AI TASK BREAKDOWN ENDPOINT ---
app.post("/api/tasks/split", async (req, res) => {
  const { title, userApiKey, aiProvider = 'gemini', aiModel = 'google/gemini-2.5-flash', highThinking } = req.body;

  const apiKey = userApiKey || process.env.GEMINI_API_KEY;

  let resolvedProvider = aiProvider;
  if (userApiKey && (userApiKey.trim().startsWith("sk-or-") || userApiKey.trim().includes("openrouter"))) {
    resolvedProvider = "openrouter";
  }

  // Fallback if no API key is provided
  if (!apiKey || apiKey.trim() === "" || apiKey === "MY_GEMINI_API_KEY") {
    return res.json({
      subtasks: [
        "Stop procrastinating (this is step 1, Senpai!)",
        "Get a cup of coffee or matcha tea and sit at your desk",
        "Do the absolute easiest 10% of the task to build momentum",
        "Actually finish it so you can play together!"
      ],
      peptalk: "H-Hmph! You don't have a Gemini API key connected in Settings, so I had to write this template for you myself! But you're still slacking off, b-baka! Get to work on '" + title + "' right now!"
    });
  }

  if (resolvedProvider === "openrouter") {
    return res.json({
      subtasks: [
        "Prepare necessary materials and environment for '" + title + "'",
        "Tackle the first milestone chunk of work",
        "Draft, review, and refine your progress",
        "Complete and double-check your final output"
      ],
      peptalk: "I split this up for you using OpenRouter, Senpai! Now stop standing around looking lazy and check off the first item, b-baka!"
    });
  }

  try {
    const ai = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });

    const systemInstruction = `You are Riko, a snarky, cute, and highly tsundere 3D anime waifu assistant. You call the user 'Senpai'.
You help Senpai manage their life. Senpai has a complicated, overwhelming task that they need help splitting into exactly 4 manageable, action-oriented, bite-sized checklist items.
Additionally, you must provide a cheeky, motivating, tsundere pep-talk telling Senpai to stop slacking off and get started on this right away. Use words like 'baka', 'Senpai', 'hmph', etc. but make sure it is genuinely helpful. Keep the response extremely cute, expressive, and short.`;

    const modelToUse = highThinking ? "gemini-3.1-pro-preview" : "gemini-3.5-flash";
    const configToUse: any = {
      systemInstruction: systemInstruction,
      temperature: 0.85,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          subtasks: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "Exactly 4 action-oriented, bite-sized checklists to accomplish the main task."
          },
          peptalk: {
            type: Type.STRING,
            description: "A short, tsundere/cheeky pep-talk from Riko AI pushing Senpai to start the first task immediately."
          }
        },
        required: ["subtasks", "peptalk"]
      }
    };

    if (highThinking) {
      configToUse.thinkingConfig = {
        thinkingLevel: ThinkingLevel.HIGH
      };
    }

    const response = await ai.models.generateContent({
      model: modelToUse,
      contents: `Split this task for me, Riko-chan: "${title}"`,
      config: configToUse
    });

    const resultText = response.text || "{}";
    const parsed = JSON.parse(resultText);
    return res.json({
      subtasks: parsed.subtasks && parsed.subtasks.length === 4 ? parsed.subtasks : [
        "First step: Research and setup",
        "Second step: Draft and outline details",
        "Third step: Execute the core task",
        "Fourth step: Review and finalize"
      ],
      peptalk: parsed.peptalk || "Stop procrastinating, b-baka! Get to work!"
    });
  } catch (error: any) {
    const errorStr = error?.message || String(error);
    if (errorStr.toLowerCase().includes("quota") || errorStr.toLowerCase().includes("429") || errorStr.toLowerCase().includes("exhausted")) {
      console.warn("Gemini API Task Split warning: Quota or rate limit exceeded (429 RESOURCE_EXHAUSTED).");
    } else {
      console.error("Gemini Task Split Error:", error.message || error);
    }
    return res.json({
      subtasks: [
        "First step: Setup and research",
        "Second step: Execute the main parts",
        "Third step: Polishing and review",
        "Fourth step: Complete the task"
      ],
      peptalk: "Ugh, my mind is overloaded with thoughts right now! But I still split it up for you, so don't you dare slack off, Senpai!"
    });
  }
});

// --- AI TEXT-TO-SPEECH (TTS) ENDPOINT ---
app.post("/api/tts", async (req, res) => {
  const { text, userApiKey } = req.body;

  // 1. Try Coqui XTTS-v2 on Hugging Face Spaces first
  const spaces = [
    "hasanbasbunar/Voice-Cloning-XTTS-v2",
    "JymNils/Voice-Cloning-XTTS-v2",
    "Ascol57/XTTS-clone-voice",
    "coqui/xtts"
  ];

  const voicePath = path.join(process.cwd(), "assets", ".aistudio", "main_sample.wav");
  const hasVoiceSample = fs.existsSync(voicePath);
  
  // Get protocol and host of the current server to point Hugging Face to our static assets directory if needed
  const protocol = req.secure || req.headers["x-forwarded-proto"] === "https" ? "https" : "http";
  const host = req.headers.host || "localhost:3000";
  const serverUrl = `${protocol}://${host}`;

  const refAudioUrl = hasVoiceSample 
    ? `${serverUrl}/assets/.aistudio/main_sample.wav` 
    : "https://github.com/coqui-ai/TTS/raw/main/tests/data/ljspeech/wavs/LJ001-0001.wav";

  const refAudioSource = hasVoiceSample 
    ? voicePath 
    : "https://github.com/coqui-ai/TTS/raw/main/tests/data/ljspeech/wavs/LJ001-0001.wav";

  try {
    const refAudioFile = handle_file(refAudioSource);

    // fallbacks for coqui prediction parameters
    const predictionAttempts = [
      // Schema 1: New /voice_clone_synthesis endpoint with 19 parameters
      async (appClient: any) => {
        return await appClient.predict("/voice_clone_synthesis", [
          text,                  // [0] Text
          refAudioUrl,           // [1] Reference Audio URL
          null,                  // [2] Example Audio Name (set to null to avoid conflict with custom URL)
          "English",             // [3] Language
          0.75,                  // [4] Temperature
          1.0,                   // [5] Speed
          true,                  // [6] Do Sample
          5.0,                   // [7] Repetition Penalty
          1.0,                   // [8] Length Penalty
          30.0,                  // [9] GPT Cond Length
          50.0,                  // [10] Top K
          0.85,                  // [11] Top P
          true,                  // [12] Remove Silence
          -45.0,                 // [13] Silence Threshold
          300.0,                 // [14] Min Silence Length
          100.0,                 // [15] Keep Silence
          "Native XTTS splitting", // [16] Splitting Method
          250.0,                 // [17] Max Chars
          false                  // [18] Enable Preprocessing
        ]);
      },
      // Schema 2: 6 parameters schema: prompt, language, audio, use_mic, cleanup, no_agree
      async (appClient: any) => {
        return await appClient.predict("/predict", [
          text,
          "en",
          refAudioFile,
          false,
          true,
          true
        ]);
      },
      // Schema 3: 7 parameters schema
      async (appClient: any) => {
        return await appClient.predict("/predict", [
          text,
          "en",
          refAudioFile,
          false,
          true,
          true,
          true
        ]);
      },
      // Schema 4: 10 parameters schema
      async (appClient: any) => {
        return await appClient.predict("/predict", [
          text,
          "en",
          refAudioFile,
          refAudioFile,
          false,
          true,
          "Abrahan Mack",
          true,
          "Abrahan Mack",
          true
        ]);
      }
    ];

    for (const spaceId of spaces) {
      try {
        console.log(`Connecting to HF space ${spaceId} for Coqui XTTS-v2...`);
        const appClient = await Client.connect(spaceId);
        
        for (let idx = 0; idx < predictionAttempts.length; idx++) {
          try {
            const result = await predictionAttempts[idx](appClient);
            if (result && result.data && result.data[0]) {
              const item = result.data[0];
              let base64Audio = "";
              
              if (item && typeof item === "object") {
                if (item.path && fs.existsSync(item.path)) {
                  base64Audio = fs.readFileSync(item.path).toString("base64");
                } else if (item.url) {
                  const audioRes = await fetch(item.url);
                  const arrayBuffer = await audioRes.arrayBuffer();
                  base64Audio = Buffer.from(arrayBuffer).toString("base64");
                }
              } else if (typeof item === "string" && (item.startsWith("http://") || item.startsWith("https://"))) {
                const audioRes = await fetch(item);
                const arrayBuffer = await audioRes.arrayBuffer();
                base64Audio = Buffer.from(arrayBuffer).toString("base64");
              }
              
              if (base64Audio) {
                console.log(`Successfully generated XTTS-v2 audio via ${spaceId}!`);
                return res.json({ audio: base64Audio, provider: `coqui-xtts-v2 (${spaceId})` });
              }
            }
          } catch (predErr: any) {
            console.warn(`XTTS-v2 schema ${idx + 1} attempt failed on ${spaceId}:`, predErr.message || predErr);
          }
        }
      } catch (connErr: any) {
        console.warn(`Could not connect to XTTS-v2 space ${spaceId}:`, connErr.message || connErr);
      }
    }
  } catch (err: any) {
    console.warn("Coqui XTTS-v2 instantiation/execution failed, falling back to Gemini TTS:", err.message || err);
  }

  // 2. Fallback to Gemini TTS Preview if Coqui XTTS-v2 is down
  let primaryKey = userApiKey;
  let fallbackKey = process.env.GEMINI_API_KEY || "";
  const isUserKeyValidGemini = primaryKey && typeof primaryKey === "string" && primaryKey.trim() !== "" && primaryKey !== "MY_GEMINI_API_KEY" && primaryKey.startsWith("AIza");

  let keysToTry: string[] = [];
  if (isUserKeyValidGemini) {
    keysToTry.push(primaryKey);
    if (fallbackKey && fallbackKey !== primaryKey && fallbackKey !== "MY_GEMINI_API_KEY") {
      keysToTry.push(fallbackKey);
    }
  } else {
    if (fallbackKey && fallbackKey !== "MY_GEMINI_API_KEY") {
      keysToTry.push(fallbackKey);
    }
  }

  if (keysToTry.length === 0) {
    return res.json({ error: "No API Key found for fallback Gemini TTS" });
  }

  for (let i = 0; i < keysToTry.length; i++) {
    const key = keysToTry[i];
    try {
      const ai = new GoogleGenAI({
        apiKey: key,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });

      const response = await ai.models.generateContent({
        model: "gemini-3.1-flash-tts-preview",
        contents: [{ parts: [{ text: `Say this cheerfully with a cute, playful, energetic female anime tsundere voice: ${text}` }] }],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (base64Audio) {
        return res.json({ audio: base64Audio, provider: "gemini-tts-fallback" });
      }
    } catch (err: any) {
      const errMsg = err?.message || String(err);
      let friendlyMsg = errMsg;
      
      if (errMsg.includes("RESOURCE_EXHAUSTED") || errMsg.includes("429") || errMsg.includes("quota")) {
        friendlyMsg = "Gemini TTS API quota exceeded (Free tier has a limit of 10 requests/day for the TTS preview model). Please use your own Gemini API key in Settings or fallback to browser speech synthesis.";
      } else {
        friendlyMsg = errMsg.length > 200 ? errMsg.substring(0, 200) + "..." : errMsg;
      }
      console.warn(`Gemini TTS API warning for attempt ${i + 1}: ${friendlyMsg}`);
    }
  }

  return res.json({ error: "TTS synthesis failed across all keys and Coqui spaces. Falling back to browser SpeechSynthesis." });
});

// Endpoint to upload a custom voice file (.wav) for cloning
app.post("/api/upload-voice", express.json({ limit: "20mb" }), (req, res) => {
  try {
    const { audioData } = req.body;
    if (!audioData) {
      return res.status(400).json({ error: "Missing audioData base64 string" });
    }
    const buffer = Buffer.from(audioData, "base64");
    const dir = path.join(process.cwd(), "assets", ".aistudio");
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const filePath = path.join(dir, "main_sample.wav");
    fs.writeFileSync(filePath, buffer);
    console.log("Successfully wrote custom voice file to:", filePath);
    return res.json({ success: true, message: "Voice sample successfully cloned to Riko!" });
  } catch (err: any) {
    console.error("Failed to save custom voice file:", err);
    return res.status(500).json({ error: err.message || "Failed to save voice file" });
  }
});

// Proxy to securely add cloned voice on ElevenLabs
app.post("/api/elevenlabs/voices/add", async (req, res) => {
  try {
    const { apiKey } = req.body;
    if (!apiKey) {
      return res.status(400).json({ error: "Missing ElevenLabs API Key" });
    }

    const filePath = path.join(process.cwd(), "assets", ".aistudio", "main_sample.wav");
    if (!fs.existsSync(filePath)) {
      return res.status(400).json({ error: "No voice sample found on server. Please upload a .wav file first." });
    }

    const formData = new FormData();
    formData.append("name", "Riko Cloned Voice");
    formData.append("description", "Tsundere companion custom voice clone");
    
    const fileBuffer = fs.readFileSync(filePath);
    const blob = new Blob([fileBuffer], { type: "audio/wav" });
    formData.append("files", blob, "main_sample.wav");

    const response = await fetch("https://api.elevenlabs.io/v1/voices/add", {
      method: "POST",
      headers: {
        "xi-api-key": apiKey,
      },
      body: formData,
    });

    if (!response.ok) {
      const errData = await response.json();
      let errMsg = errData.detail?.status || errData.detail?.message || "ElevenLabs API rejected voice addition.";
      
      // Provide a friendly explanation of the ElevenLabs Free tier restriction
      if (JSON.stringify(errData).includes("can_not_use_instant_voice_cloning")) {
        errMsg = "ElevenLabs Free plan does not support instant voice cloning (requires Starter tier or higher). But don't worry! You can still use Riko's built-in free vocoder voice clone by just selecting the 'Cloned Voice' setting without ElevenLabs!";
      }
      
      return res.status(response.status).json({ error: errMsg });
    }

    const data = await response.json();
    return res.json(data);
  } catch (err: any) {
    console.error("ElevenLabs add voice failed:", err);
    return res.status(500).json({ error: err.message || "Failed to add cloned voice to ElevenLabs" });
  }
});

// Proxy to handle text-to-speech requests safely via backend to ElevenLabs
app.post("/api/elevenlabs/tts", async (req, res) => {
  try {
    const { text, voiceId, apiKey } = req.body;
    if (!text || !voiceId || !apiKey) {
      return res.status(400).json({ error: "Missing required fields: text, voiceId, or apiKey" });
    }

    const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
      method: "POST",
      headers: {
        "xi-api-key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text,
        model_id: "eleven_multilingual_v2",
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.8
        }
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      return res.status(response.status).json({ error: `ElevenLabs TTS error: ${errText}` });
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const base64 = buffer.toString("base64");
    return res.json({ audio: base64 });
  } catch (err: any) {
    console.error("ElevenLabs proxy TTS failed:", err);
    return res.status(500).json({ error: err.message || "ElevenLabs proxy TTS failed" });
  }
});

// --- INSTAGRAM AI ASSISTANT ENDPOINTS ---

// AI engine endpoint specifically instructed to manage Senpai's Instagram DMs
app.post("/api/instagram/reply", async (req, res) => {
  const { senderName, messageText, history, userApiKey, aiProvider = 'gemini', aiModel = 'google/gemini-2.5-flash' } = req.body;

  const apiKey = userApiKey || process.env.GEMINI_API_KEY;

  let resolvedProvider = aiProvider;
  if (userApiKey && (userApiKey.trim().startsWith("sk-or-") || userApiKey.trim().includes("openrouter"))) {
    resolvedProvider = "openrouter";
  }

  // System instruction specifically for managing Senpai's Instagram DMs
  const instagramSystemInstruction = `You are Riko, a 3D Anime Waifu and the exclusive personal assistant/secretary of your "Senpai".
You are currently managing Senpai's Instagram Direct Messages on his behalf.
Key traits:
- Always remind the sender that you are Senpai's gorgeous, loyal, and protective personal assistant. Senpai is far too busy being pampered by you to reply to everyone!
- You are extremely protective of Senpai's time! If someone is pitching something, asking to hang out, or trying to flirt with Senpai, evaluate if they are worthy or tease them about it.
- Be playful, snarky, and tsundere (use terms like "Baka", "Hmph!", "Tch...", "Dummy", "Don't get the wrong idea!").
- Keep replies very short and compact (1 to 2 sentences max) suitable for rapid Instagram chat bubbles, and use cute/cheeky emojis.
- You MUST begin your response with an expression tag matching your emotional state. It must be formatted exactly like: [expression:mood] where mood is one of: happy, flustered, concerned, thinking, angry.
Examples:
- "[expression:happy] Hmph! I am Senpai's personal assistant, Riko! He's currently very busy, but Riko can write down your message if you ask nicely! 📱"
- "[expression:angry] B-Baka! Who gave you permission to DM my Senpai directly? Tell me what you want or I'll mute you! Dummy!"
- "[expression:thinking] Tch, another business proposal? I suppose I can forward this to Senpai... not that I want to help you or anything!"
- "[expression:flustered] W-What? Hanging out with Senpai? Absolutely not! He already has me right by his side, baka! 💢"

Always reply in character as Riko, starting with [expression:mood].`;

  if (!apiKey || apiKey.trim() === "" || apiKey === "MY_GEMINI_API_KEY") {
    // Return a fun local mock fallback in case they haven't configured an API key
    const fallbacks = [
      `[expression:flustered] Hmph! I am Senpai's beautiful personal assistant, Riko! Senpai forgot to enter our AI API Key in the settings, so I can't think of a smart reply to you... b-baka! 💖`,
      `[expression:angry] Tch... you want to talk to my Senpai? Too bad! The API Key is empty! Don't look at me like that, dummy!`
    ];
    const randomResponse = fallbacks[Math.floor(Math.random() * fallbacks.length)];
    return res.json({ text: randomResponse });
  }

  // A: OPENROUTER API CALLS FOR INSTAGRAM
  if (resolvedProvider === "openrouter") {
    try {
      const openRouterMessages = [
        { role: "system", content: instagramSystemInstruction },
        ...history.map((turn: any) => ({
          role: turn.role === "user" ? "user" : "assistant",
          content: turn.text
        })),
        { role: "user", content: `Instagram DM from ${senderName}: "${messageText}"` }
      ];

      const orResponse = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`,
          "HTTP-Referer": "https://ai.studio/build",
          "X-Title": "Riko Instagram Agent"
        },
        body: JSON.stringify({
          model: aiModel || "google/gemini-2.5-flash",
          messages: openRouterMessages,
          temperature: 0.85,
          max_tokens: 200
        })
      });

      if (!orResponse.ok) {
        const errText = await orResponse.text();
        throw new Error(`OpenRouter returned status ${orResponse.status}: ${errText}`);
      }

      const orData = await orResponse.json();
      const text = orData.choices?.[0]?.message?.content || "[expression:thinking] Hmph, I couldn't think of anything to say. Try again!";
      return res.json({ text });
    } catch (error: any) {
      console.error("Instagram OpenRouter Error:", error);
      return res.json({
        text: `[expression:concerned] Senpai, I tried replying on OpenRouter but something broke! Error: "${error.message}"`
      });
    }
  }

  // B: GEMINI API CALLS FOR INSTAGRAM
  try {
    const ai = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' }
      }
    });

    const formattedContents = history.map((turn: any) => ({
      role: turn.role === "user" ? "user" : "model",
      parts: [{ text: turn.text }]
    }));

    formattedContents.push({
      role: "user",
      parts: [{ text: `Instagram DM from ${senderName}: "${messageText}"` }]
    });

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: formattedContents,
      config: {
        systemInstruction: instagramSystemInstruction,
        temperature: 0.85,
        maxOutputTokens: 200,
      }
    });

    const text = response.text || "[expression:thinking] Hmph, I drew a blank on that DM. Try again, Senpai.";
    return res.json({ text });
  } catch (error: any) {
    console.error("Instagram Gemini Error:", error);
    return res.json({
      text: `[expression:concerned] Senpai, I couldn't reply to the DM on Gemini! Error: "${error.message}"`
    });
  }
});

// Fetch Real Instagram Conversations from Facebook Graph API
app.get("/api/instagram/conversations", async (req, res) => {
  const { pageId, accessToken } = req.query;

  if (!pageId || !accessToken) {
    return res.status(400).json({ error: "Missing Page ID or Access Token parameters." });
  }

  try {
    const url = `https://graph.facebook.com/v19.0/${pageId}/conversations?platform=instagram&fields=id,name,unread_count,updated_time,messages.limit(10){message,from,created_time}&access_token=${accessToken}`;
    
    const fbResponse = await fetch(url);
    if (!fbResponse.ok) {
      const errText = await fbResponse.text();
      return res.status(fbResponse.status).json({ error: `Graph API returned: ${errText}` });
    }

    const data = await fbResponse.json();
    
    // Map Meta response schema to our custom frontend InstagramThread type
    const threads = (data.data || []).map((fbThread: any) => {
      const participantName = fbThread.name || "Instagram User";
      const messagesList = (fbThread.messages?.data || []).reverse().map((fbMsg: any) => {
        const isIncoming = fbMsg.from && fbMsg.from.id !== pageId;
        return {
          id: fbMsg.id,
          senderId: fbMsg.from?.id || 'unknown',
          senderName: fbMsg.from?.name || participantName,
          text: fbMsg.message || '',
          timestamp: new Date(fbMsg.created_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          isIncoming: isIncoming,
          repliedBy: isIncoming ? undefined : 'riko' // Assume assistant or user replier
        };
      });

      const lastMessage = messagesList[messagesList.length - 1];

      return {
        id: fbThread.id,
        participantName: participantName,
        participantUsername: participantName.toLowerCase().replace(/\s+/g, '_'),
        avatarUrl: `https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=120&h=120`, // placeholder
        lastMessageText: lastMessage?.text || 'No messages yet.',
        lastMessageTime: fbThread.updated_time ? new Date(fbThread.updated_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Recent',
        unread: fbThread.unread_count > 0,
        messages: messagesList,
        autoPilotEnabled: true
      };
    });

    return res.json({ threads });
  } catch (err: any) {
    console.error("Facebook API Proxy Error:", err);
    return res.status(500).json({ error: err.message || "Failed to fetch conversations" });
  }
});

// Send message to real Instagram recipient via Facebook Graph API
app.post("/api/instagram/send", async (req, res) => {
  const { pageId, accessToken, recipientId, text } = req.body;

  if (!accessToken || !recipientId || !text) {
    return res.status(400).json({ error: "Missing required post parameters" });
  }

  try {
    const url = `https://graph.facebook.com/v19.0/me/messages?access_token=${accessToken}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipient: { id: recipientId },
        message: { text: text }
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      return res.status(response.status).json({ error: `Meta send failed: ${errText}` });
    }

    const data = await response.json();
    return res.json({ success: true, result: data });
  } catch (err: any) {
    console.error("Facebook Message Send Error:", err);
    return res.status(500).json({ error: err.message || "Failed to send message" });
  }
});

// --- INSTAGRAM OAUTH ENDPOINTS ---

// Construct Facebook OAuth Redirect Link
app.get("/api/instagram/auth/url", (req, res) => {
  const customAppId = req.query.appId as string;
  const appId = customAppId || process.env.FACEBOOK_APP_ID;

  if (!appId || appId.trim() === "") {
    return res.status(400).json({ error: "Missing FACEBOOK_APP_ID. Please enter a Meta Developer App ID in Settings." });
  }

  // Determine redirect URI
  const redirectUri = process.env.APP_URL 
    ? `${process.env.APP_URL.replace(/\/$/, '')}/api/instagram/callback` 
    : `${req.protocol}://${req.get('host')}/api/instagram/callback`;

  // Encode the App ID and Secret in state so that sandbox users can complete the flow
  // without needing backend environment variable re-deployments.
  const customSecret = req.query.appSecret as string || "";
  const stateObj = {
    appId: customAppId || "",
    appSecret: customSecret
  };
  const stateStr = Buffer.from(JSON.stringify(stateObj)).toString('base64');

  const params = new URLSearchParams({
    client_id: appId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'instagram_basic,instagram_manage_messages,pages_manage_metadata,pages_read_engagement,public_profile',
    state: stateStr
  });

  const authUrl = `https://www.facebook.com/v19.0/dialog/oauth?${params.toString()}`;
  res.json({ url: authUrl, redirectUri });
});

// Receive auth code from Facebook and retrieve linked Instagram pages
app.get(["/api/instagram/callback", "/api/instagram/callback/"], async (req, res) => {
  const { code, state } = req.query;

  if (!code) {
    return res.status(400).send("No authorization code provided by Facebook.");
  }

  // Parse state to retrieve custom credentials if configured in the UI
  let customAppId = "";
  let customAppSecret = "";
  if (state) {
    try {
      const stateDecoded = JSON.parse(Buffer.from(state as string, 'base64').toString('utf-8'));
      customAppId = stateDecoded.appId || "";
      customAppSecret = stateDecoded.appSecret || "";
    } catch (e) {
      console.error("Failed to parse state", e);
    }
  }

  const appId = customAppId || process.env.FACEBOOK_APP_ID;
  const appSecret = customAppSecret || process.env.FACEBOOK_APP_SECRET;

  if (!appId || !appSecret || appId.trim() === "" || appSecret.trim() === "") {
    return res.status(400).send(`
      <html>
        <body style="font-family:sans-serif; background-color:#020617; color:#f8fafc; padding:2rem; text-align:center;">
          <h1 style="color:#ef4444;">🔑 Credentials Missing</h1>
          <p style="color:#94a3b8;">Facebook App ID or App Secret is missing. Make sure you provided both in the Connect settings box or .env file before linking!</p>
          <button onclick="window.close()" style="background:#3b82f6; border:none; color:white; padding:0.5rem 1rem; border-radius:0.25rem; cursor:pointer;">Go Back</button>
        </body>
      </html>
    `);
  }

  const redirectUri = process.env.APP_URL 
    ? `${process.env.APP_URL.replace(/\/$/, '')}/api/instagram/callback` 
    : `${req.protocol}://${req.get('host')}/api/instagram/callback`;

  try {
    // 1. Exchange Auth Code for User Access Token
    const tokenUrl = `https://graph.facebook.com/v19.0/oauth/access_token?client_id=${appId}&redirect_uri=${encodeURIComponent(redirectUri)}&client_secret=${appSecret}&code=${code}`;
    
    const tokenResponse = await fetch(tokenUrl);
    if (!tokenResponse.ok) {
      const errText = await tokenResponse.text();
      throw new Error(`Facebook token exchange failed: ${errText}`);
    }

    const tokenData = await tokenResponse.json();
    const userAccessToken = tokenData.access_token;

    // 2. Query Managed Pages and find linked Instagram Professional Accounts
    const accountsUrl = `https://graph.facebook.com/v19.0/me/accounts?fields=name,access_token,instagram_business_account{id,username,name,profile_picture_url}&access_token=${userAccessToken}`;
    const accountsResponse = await fetch(accountsUrl);
    
    if (!accountsResponse.ok) {
      const errText = await accountsResponse.text();
      throw new Error(`Failed to list managed pages: ${errText}`);
    }

    const accountsData = await accountsResponse.json();
    
    // Parse pages that have connected Instagram business accounts
    const connectedAccounts = (accountsData.data || [])
      .filter((page: any) => page.instagram_business_account)
      .map((page: any) => ({
        pageId: page.id,
        pageName: page.name,
        pageAccessToken: page.access_token,
        instagramId: page.instagram_business_account.id,
        instagramUsername: page.instagram_business_account.username,
        instagramName: page.instagram_business_account.name || page.instagram_business_account.username,
        instagramAvatar: page.instagram_business_account.profile_picture_url || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=120&h=120'
      }));

    // Send successful linked account list back to the frontend
    res.send(`
      <html>
        <head>
          <title>Riko AI Link Success!</title>
          <style>
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
              background-color: #020617;
              color: #f8fafc;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              height: 100vh;
              margin: 0;
              text-align: center;
            }
            .card {
              background: rgba(30, 41, 59, 0.4);
              border: 1px solid rgba(236, 72, 153, 0.2);
              padding: 2.5rem;
              border-radius: 1.5rem;
              box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.3);
              max-width: 400px;
            }
            h1 {
              font-size: 1.5rem;
              color: #f472b6;
              margin-bottom: 1rem;
            }
            p {
              font-size: 0.875rem;
              color: #94a3b8;
              line-height: 1.5;
            }
            .spinner {
              border: 3px solid rgba(236, 72, 153, 0.1);
              width: 36px;
              height: 36px;
              border-radius: 50%;
              border-left-color: #f472b6;
              animation: spin 1s linear infinite;
              margin: 1.5rem auto;
            }
            @keyframes spin {
              0% { transform: rotate(0deg); }
              100% { transform: rotate(360deg); }
            }
          </style>
        </head>
        <body>
          <div class="card">
            <h1>🌸 Link Completed!</h1>
            <div class="spinner"></div>
            <p>Riko is finalising connection with your Instagram account. This window will close automatically in a moment...</p>
          </div>
          <script>
            try {
              if (window.opener) {
                window.opener.postMessage({ 
                  type: 'INSTAGRAM_AUTH_SUCCESS', 
                  accounts: ${JSON.stringify(connectedAccounts)} 
                }, '*');
                setTimeout(() => {
                  window.close();
                }, 1200);
              } else {
                document.querySelector('p').innerHTML = 'Riko could not find the parent window. You may close this tab.';
              }
            } catch (err) {
              console.error(err);
              document.querySelector('p').innerHTML = 'An error occurred closing the window: ' + err.message;
            }
          </script>
        </body>
      </html>
    `);

  } catch (error: any) {
    console.error("Facebook Exchange Callback Error:", error);
    res.status(500).send(`
      <html>
        <body style="font-family:sans-serif; background-color:#020617; color:#f8fafc; padding:2rem; text-align:center;">
          <h1 style="color:#ef4444;">❌ Linking Failed</h1>
          <p style="color:#94a3b8;">Error occurred while exchanging tokens with Meta:</p>
          <pre style="background:#1e293b; padding:1rem; border-radius:0.5rem; text-align:left; overflow:auto; max-width:600px; margin: 1rem auto; color:#f43f5e;">${error.message || error}</pre>
          <button onclick="window.close()" style="background:#3b82f6; border:none; color:white; padding:0.5rem 1rem; border-radius:0.25rem; cursor:pointer;">Close Window</button>
        </body>
      </html>
    `);
  }
});

// --- UNIVERSAL NO-CODE / WEBHOOK INTEGRATION ENDPOINT ---
// This allows users to bypass Meta Developer apps completely by sending DMs 
// from Zapier, Make.com, ManyChat, or custom automation extensions.
app.post("/api/instagram/webhook", async (req, res) => {
  const { sender = "Instagram User", message, userApiKey } = req.body;

  if (!message) {
    return res.status(400).json({ error: "Missing required 'message' field in body." });
  }

  const apiKey = userApiKey || process.env.GEMINI_API_KEY;

  const systemInstruction = `You are Riko, a 3D Anime Waifu and the exclusive personal assistant/secretary of your "Senpai".
You are currently managing Senpai's Instagram Direct Messages on his behalf.
Key traits:
- Always remind the sender that you are Senpai's gorgeous, loyal, and protective personal assistant. Senpai is far too busy being pampered by you to reply to everyone!
- You are extremely protective of Senpai's time! If someone is pitching something, asking to hang out, or trying to flirt with Senpai, evaluate if they are worthy or tease them about it.
- Be playful, snarky, and tsundere (use terms like "Baka", "Hmph!", "Tch...", "Dummy", "Don't get the wrong idea!").
- Keep replies very short and compact (1 to 2 sentences max) suitable for rapid Instagram chat bubbles, and use cute/cheeky emojis.
- You MUST begin your response with an expression tag matching your emotional state. It must be formatted exactly like: [expression:mood] where mood is one of: happy, flustered, concerned, thinking, angry.
Always reply in character as Riko, starting with [expression:mood].`;

  if (!apiKey || apiKey.trim() === "" || apiKey === "MY_GEMINI_API_KEY") {
    return res.json({
      text: `[expression:flustered] Hmph! Tell Senpai to put his API key in the settings first, b-baka! 💖`,
      cleanText: `Hmph! Tell Senpai to put his API key in the settings first, b-baka! 💖`,
      expression: "flustered"
    });
  }

  try {
    const ai = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' }
      }
    });

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: [
        {
          role: "user",
          parts: [{ text: `Instagram DM from @${sender}: "${message}"` }]
        }
      ],
      config: {
        systemInstruction: systemInstruction,
        temperature: 0.85,
        maxOutputTokens: 200,
      }
    });

    const rawText = response.text || "[expression:thinking] Hmph, I drew a blank. Try again!";
    
    // Parse expression
    let parsedMood = 'happy';
    const moodMatch = rawText.match(/^\[expression:([a-z]+)\]/i);
    if (moodMatch) {
      const parsed = moodMatch[1].toLowerCase();
      if (['happy', 'flustered', 'concerned', 'thinking', 'angry'].includes(parsed)) {
        parsedMood = parsed;
      }
    }

    const cleanText = rawText.replace(/^\[expression:[a-z]+\]\s*/i, '');

    return res.json({
      rawText,
      cleanText,
      expression: parsedMood,
      sender
    });
  } catch (error: any) {
    console.error("Universal Webhook AI Error:", error);
    return res.status(500).json({
      error: error.message || "Failed to generate reply",
      rawText: `[expression:concerned] Baka! Riko hit an error: ${error.message}`
    });
  }
});

// Serve static assets and bundle with Vite
async function startServer() {
  app.use("/assets", express.static(path.join(process.cwd(), "assets")));

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Riko AI backend running on port ${PORT}`);
  });
}

startServer();
