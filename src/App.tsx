/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Message, Task, Note, Reminder, Stats, Mood } from './types';
import RikoAvatar from './components/RikoAvatar';
import RikoChat from './components/RikoChat';
import RikoOrganizer from './components/RikoOrganizer';
import RikoDiary from './components/RikoDiary';
import RikoSettings from './components/RikoSettings';
import RikoInstagram from './components/RikoInstagram';
import { 
  Heart, 
  Sparkles, 
  MessageSquare, 
  ClipboardList, 
  Settings as SettingsIcon,
  HelpCircle,
  TrendingUp,
  Award,
  Crown,
  Instagram,
  AlertTriangle
} from 'lucide-react';

// Helper to cached custom voice print impulse response buffer
let cachedClonedImpulseBuffer: AudioBuffer | null = null;

async function getClonedImpulseBuffer(ctx: AudioContext): Promise<AudioBuffer | null> {
  if (cachedClonedImpulseBuffer) return cachedClonedImpulseBuffer;
  try {
    const res = await fetch("/assets/.aistudio/main_sample.wav");
    if (!res.ok) throw new Error("Could not fetch main_sample.wav");
    const arrayBuffer = await res.arrayBuffer();
    // Use copy to prevent mutating or locking original ArrayBuffer
    cachedClonedImpulseBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
    return cachedClonedImpulseBuffer;
  } catch (err) {
    console.warn("Failed to load custom voice reference from main_sample.wav:", err);
    return null;
  }
}

function analyzeFormants(audioBuffer: AudioBuffer) {
  const data = audioBuffer.getChannelData(0);
  const sampleRate = audioBuffer.sampleRate;
  
  // Calculate zero crossings to estimate pitch
  let crossings = 0;
  for (let i = 1; i < Math.min(data.length, 12000); i++) {
    if ((data[i] >= 0 && data[i-1] < 0) || (data[i] < 0 && data[i-1] >= 0)) {
      crossings++;
    }
  }
  const estimatedPitch = (crossings / 2) / (Math.min(data.length, 12000) / sampleRate);
  
  // Pick formant frequencies matching standard phonetic resonance peaks of the sample
  const isHighPitch = estimatedPitch > 190 || estimatedPitch < 60;
  const formants = isHighPitch 
    ? { f1: 850, f2: 2100, f3: 2950 } // Feminine / cute anime range
    : { f1: 550, f2: 1550, f3: 2350 }; // Lower pitch range
    
  return { pitch: estimatedPitch, formants };
}

// Helper to encode raw 24kHz 16-bit mono PCM into a standard WAV file ArrayBuffer
function encodeWAV(samples: Int16Array, sampleRate: number = 24000) {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  const writeString = (view: DataView, offset: number, string: string) => {
    for (let i = 0; i < string.length; i++) {
      view.setUint8(offset + i, string.charCodeAt(i));
    }
  };

  /* RIFF identifier */
  writeString(view, 0, 'RIFF');
  /* file length */
  view.setUint32(4, 36 + samples.length * 2, true);
  /* RIFF type */
  writeString(view, 8, 'WAVE');
  /* format chunk identifier */
  writeString(view, 12, 'fmt ');
  /* format chunk length */
  view.setUint32(16, 16, true);
  /* sample format (raw) */
  view.setUint16(20, 1, true); // PCM - Integer
  /* channel count */
  view.setUint16(22, 1, true); // Mono
  /* sample rate */
  view.setUint32(24, sampleRate, true);
  /* byte rate (sample rate * block align) */
  view.setUint32(28, sampleRate * 2, true);
  /* block align (channel count * bytes per sample) */
  view.setUint16(32, 2, true);
  /* bits per sample */
  view.setUint16(34, 16, true);
  /* data chunk identifier */
  writeString(view, 36, 'data');
  /* data chunk length */
  view.setUint32(40, samples.length * 2, true);

  // Write PCM samples
  let offset = 44;
  for (let i = 0; i < samples.length; i++, offset += 2) {
    view.setInt16(offset, samples[i], true);
  }

  return buffer;
}

export default function App() {
  // --- Core States ---
  const [userName, setUserName] = useState<string>(() => {
    return localStorage.getItem('riko_username') || 'Senpai';
  });

  const [userApiKey, setUserApiKey] = useState<string>(() => {
    return localStorage.getItem('riko_custom_api_key') || '';
  });

  const [aiProvider, setAiProvider] = useState<'gemini' | 'openrouter'>(() => {
    return (localStorage.getItem('riko_ai_provider') as 'gemini' | 'openrouter') || 'gemini';
  });

  const [aiModel, setAiModel] = useState<string>(() => {
    return localStorage.getItem('riko_ai_model') || 'google/gemini-2.5-flash';
  });

  const [highThinking, setHighThinking] = useState<boolean>(() => {
    return localStorage.getItem('riko_high_thinking') === 'true';
  });

  const [activePanel, setActivePanel] = useState<'chat' | 'organizer' | 'diary' | 'instagram' | 'settings'>('chat');
  const [mood, setMood] = useState<Mood>('happy');
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(true);
  const [voiceEngine, setVoiceEngine] = useState<'prebuilt' | 'cloned'>(() => {
    return (localStorage.getItem('riko_voice_engine') as 'prebuilt' | 'cloned') || 'prebuilt';
  });
  const [isVrmActive, setIsVrmActive] = useState<boolean>(false);

  // --- Pomodoro, Alarms, and Focus Lock ---
  const [isPomodoroActive, setIsPomodoroActive] = useState<boolean>(false);
  const [organizerTab, setOrganizerTab] = useState<'tasks' | 'notes' | 'reminders' | 'pomodoro'>('tasks');
  const [spokenReminders, setSpokenReminders] = useState<string[]>([]);
  const [reminderAlert, setReminderAlert] = useState<Reminder | null>(null);

  // --- Persistence Lists ---
  const [messages, setMessages] = useState<Message[]>([]);

  const [tasks, setTasks] = useState<Task[]>(() => {
    const saved = localStorage.getItem('riko_tasks');
    return saved ? JSON.parse(saved) : [
      { id: '1', title: 'Start chatting with Riko AI', priority: 'high', completed: true, createdAt: new Date().toISOString() },
      { id: '2', title: 'Upload a custom .vrm model in settings', priority: 'medium', completed: false, createdAt: new Date().toISOString() },
      { id: '3', title: 'Give Riko some matcha donuts!', priority: 'low', completed: false, createdAt: new Date().toISOString() },
    ];
  });

  const [notes, setNotes] = useState<Note[]>(() => {
    const saved = localStorage.getItem('riko_notes');
    return saved ? JSON.parse(saved) : [
      { id: '1', title: 'Waifu Protocol', content: 'Riko loves sweets. Teasing her makes her cheeks blush pink!', updatedAt: new Date().toISOString() }
    ];
  });

  const [reminders, setReminders] = useState<Reminder[]>(() => {
    const saved = localStorage.getItem('riko_reminders');
    return saved ? JSON.parse(saved) : [
      { id: '1', text: 'Daily bond check-in with Riko', dateTime: new Date(Date.now() + 3600000).toISOString(), completed: false }
    ];
  });

  const [stats, setStats] = useState<Stats>(() => {
    const saved = localStorage.getItem('riko_stats');
    return saved ? JSON.parse(saved) : {
      affection: 25,
      messagesSent: 0,
      giftsGiven: 0,
      level: 1,
      exp: 0
    };
  });

  // --- Sync storage changes ---
  useEffect(() => {
    localStorage.setItem('riko_username', userName);
  }, [userName]);

  useEffect(() => {
    localStorage.setItem('riko_tasks', JSON.stringify(tasks));
  }, [tasks]);

  useEffect(() => {
    localStorage.setItem('riko_notes', JSON.stringify(notes));
  }, [notes]);

  useEffect(() => {
    localStorage.setItem('riko_reminders', JSON.stringify(reminders));
  }, [reminders]);

  useEffect(() => {
    localStorage.setItem('riko_stats', JSON.stringify(stats));
  }, [stats]);

  useEffect(() => {
    localStorage.setItem('riko_ai_provider', aiProvider);
  }, [aiProvider]);

  useEffect(() => {
    localStorage.setItem('riko_ai_model', aiModel);
  }, [aiModel]);

  useEffect(() => {
    localStorage.setItem('riko_high_thinking', String(highThinking));
  }, [highThinking]);

  useEffect(() => {
    localStorage.setItem('riko_voice_engine', voiceEngine);
  }, [voiceEngine]);


  // --- Welcome Message on start ---
  useEffect(() => {
    if (messages.length === 0) {
      setMessages([
        {
          id: 'welcome',
          role: 'model',
          text: `[expression:happy] Ah, ${userName}! You're finally here! Hmph, I definitely wasn't waiting for you or anything, dummy! What do you want to do today?`,
          timestamp: new Date().toISOString(),
          mood: 'happy'
        }
      ]);
    }
  }, []);

  // --- TTS Speech Synthesis and Custom Audio Generation ---
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);
  const currentAudioContextRef = useRef<AudioContext | null>(null);
  const currentSourceNodeRef = useRef<AudioBufferSourceNode | null>(null);

  const speakText = async (text: string) => {
    if (!voiceEnabled) return;

    // Clean up expression tag
    const cleanText = text.replace(/\[expression:[a-z]+\]\s*/i, "");

    // 1. Cancel existing speech, HTML Audio, and Web Audio Context
    window.speechSynthesis.cancel();
    if (currentAudioRef.current) {
      currentAudioRef.current.pause();
      currentAudioRef.current = null;
    }
    if (currentSourceNodeRef.current) {
      try {
        currentSourceNodeRef.current.stop();
      } catch (e) {}
      currentSourceNodeRef.current = null;
    }
    if (currentAudioContextRef.current) {
      try {
        currentAudioContextRef.current.close();
      } catch (e) {}
      currentAudioContextRef.current = null;
    }

    // ElevenLabs Premium Custom Cloning Hook
    const elKey = localStorage.getItem("riko_elevenlabs_key");
    const elVoiceId = localStorage.getItem("riko_elevenlabs_voice_id");
    if (voiceEngine === 'cloned' && elKey && elVoiceId) {
      try {
        setIsSpeaking(true);
        const response = await fetch("/api/elevenlabs/tts", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            text: cleanText,
            voiceId: elVoiceId,
            apiKey: elKey
          })
        });

        if (!response.ok) {
          const errData = await response.json();
          throw new Error(errData.error || "ElevenLabs proxy TTS call failed.");
        }

        const data = await response.json();
        if (!data.audio) {
          throw new Error("No audio returned from ElevenLabs proxy.");
        }

        // Convert base64 audio response to blob URL
        const binaryString = window.atob(data.audio);
        const len = binaryString.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }
        const audioBlob = new Blob([bytes], { type: "audio/mpeg" });
        const audioUrl = URL.createObjectURL(audioBlob);

        // Attach the audioUrl to the latest assistant message
        setMessages(prev => {
          const updated = [...prev];
          for (let i = updated.length - 1; i >= 0; i--) {
            if (updated[i].role === 'model') {
              updated[i] = { ...updated[i], audioUrl };
              break;
            }
          }
          return updated;
        });

        const audio = new Audio(audioUrl);
        currentAudioRef.current = audio;

        audio.onended = () => {
          setIsSpeaking(false);
          currentAudioRef.current = null;
        };

        audio.onerror = () => {
          setIsSpeaking(false);
          currentAudioRef.current = null;
        };

        await audio.play();
        return; // Success!
      } catch (err) {
        console.warn("ElevenLabs Premium voice clone generation failed, falling back to Web Audio formant vocoder clone:", err);
      }
    }

    // 2. Try high-quality custom .wav generation via Express server API (it handles key fallbacks gracefully)
    try {
      setIsSpeaking(true);
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: cleanText, userApiKey })
      });

      if (!res.ok) throw new Error("TTS API call failed");
      const data = await res.json();

      if (data.audio) {
        // Decode base64 to binary ArrayBuffer
        const binaryString = window.atob(data.audio);
        const len = binaryString.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }

        // The data returned from the server (both Gemini TTS fallback and Coqui XTTS-v2 spaces)
        // is already a standard fully structured audio file container (with RIFF/WAV or MP3 headers).
        // Therefore, we can wrap the raw bytes directly into a Blob and play it!
        const audioBlob = new Blob([bytes], { type: "audio/wav" });
        const audioUrl = URL.createObjectURL(audioBlob);

        // Attach the audioUrl to the latest assistant message
        setMessages(prev => {
          const updated = [...prev];
          for (let i = updated.length - 1; i >= 0; i--) {
            if (updated[i].role === 'model') {
              updated[i] = { ...updated[i], audioUrl: audioUrl };
              break;
            }
          }
          return updated;
        });

        if (voiceEngine === 'cloned') {
          // Play via Web Audio API with a parallel formant filter and pitch matching signature
          const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
          currentAudioContextRef.current = ctx;

          // Decode standard audio file format bytes directly (decodeAudioData auto-detects container format)
          const audioBuffer = await ctx.decodeAudioData(bytes.buffer.slice(0));
          const source = ctx.createBufferSource();
          source.buffer = audioBuffer;
          currentSourceNodeRef.current = source;

          let lastNode: AudioNode = source;

          // Default high-quality anime girl frequencies
          const defaultFormants = { f1: 850, f2: 2100, f3: 2950 };

          const impulse = await getClonedImpulseBuffer(ctx);
          if (impulse) {
            try {
              const analysis = analyzeFormants(impulse);
              defaultFormants.f1 = analysis.formants.f1;
              defaultFormants.f2 = analysis.formants.f2;
              defaultFormants.f3 = analysis.formants.f3;

              // Dynamically scale pitch playback rate to match the target average pitch!
              // average Gemini Kore is ~220Hz.
              const targetPitch = analysis.pitch;
              if (targetPitch > 80 && targetPitch < 400) {
                const ratio = targetPitch / 220;
                const clampedRatio = Math.max(0.78, Math.min(1.30, ratio));
                source.playbackRate.setValueAtTime(clampedRatio, ctx.currentTime);
              }
            } catch (err) {
              console.warn("Could not extract custom voice formants, using defaults:", err);
            }
          }

          // Build a triple parallel formant resonance bandpass tract
          const f1Filter = ctx.createBiquadFilter();
          f1Filter.type = "bandpass";
          f1Filter.frequency.setValueAtTime(defaultFormants.f1, ctx.currentTime);
          f1Filter.Q.setValueAtTime(10, ctx.currentTime);

          const f2Filter = ctx.createBiquadFilter();
          f2Filter.type = "bandpass";
          f2Filter.frequency.setValueAtTime(defaultFormants.f2, ctx.currentTime);
          f2Filter.Q.setValueAtTime(8, ctx.currentTime);

          const f3Filter = ctx.createBiquadFilter();
          f3Filter.type = "bandpass";
          f3Filter.frequency.setValueAtTime(defaultFormants.f3, ctx.currentTime);
          f3Filter.Q.setValueAtTime(8, ctx.currentTime);

          // Balance gains
          const g1 = ctx.createGain();
          const g2 = ctx.createGain();
          const g3 = ctx.createGain();
          g1.gain.setValueAtTime(0.55, ctx.currentTime);
          g2.gain.setValueAtTime(0.35, ctx.currentTime);
          g3.gain.setValueAtTime(0.25, ctx.currentTime);

          source.connect(f1Filter);
          source.connect(f2Filter);
          source.connect(f3Filter);

          f1Filter.connect(g1);
          f2Filter.connect(g2);
          f3Filter.connect(g3);

          const formantMerger = ctx.createGain();
          g1.connect(formantMerger);
          g2.connect(formantMerger);
          g3.connect(formantMerger);

          // Blend with dry signal to keep voice crystal clear but with customized voice print
          const dryGain = ctx.createGain();
          dryGain.gain.setValueAtTime(0.50, ctx.currentTime);
          source.connect(dryGain);

          const merger = ctx.createGain();
          formantMerger.connect(merger);
          dryGain.connect(merger);

          // Sweetener high-shelf eq filter
          const eq = ctx.createBiquadFilter();
          eq.type = "highshelf";
          eq.frequency.setValueAtTime(3200, ctx.currentTime);
          eq.gain.setValueAtTime(4, ctx.currentTime);

          merger.connect(eq);
          lastNode = eq;

          lastNode.connect(ctx.destination);

          source.onended = () => {
            setIsSpeaking(false);
            if (currentSourceNodeRef.current === source) {
              currentSourceNodeRef.current = null;
            }
            ctx.close();
            if (currentAudioContextRef.current === ctx) {
              currentAudioContextRef.current = null;
            }
          };

          source.start(0);
        } else {
          // Play standard audio element (Option A: Prebuilt)
          const audio = new Audio(audioUrl);
          currentAudioRef.current = audio;

          audio.onended = () => {
            setIsSpeaking(false);
            currentAudioRef.current = null;
          };

          audio.onerror = () => {
            setIsSpeaking(false);
            currentAudioRef.current = null;
          };

          await audio.play();
        }

        return; // Success! Skip standard Web Speech fallback
      } else if (data.error) {
        throw new Error(data.error);
      } else {
        throw new Error("No audio returned from server");
      }
    } catch (err) {
      console.warn("Gemini TTS voice generation failed, falling back to local speech synthesis:", err);
    }

    // 3. Fallback: Browser Web Speech API
    const utterance = new SpeechSynthesisUtterance(cleanText);
    
    // Configure high-pitched cute anime girl voice (pitch 1.35x, rate 1.1x)
    utterance.pitch = 1.35;
    utterance.rate = 1.05;

    // Find custom voices
    const voices = window.speechSynthesis.getVoices();
    // Prefer female/google sounding voices
    const preferredVoice = voices.find(v => 
      v.name.toLowerCase().includes('google') || 
      v.name.toLowerCase().includes('female') || 
      v.name.toLowerCase().includes('zira') || 
      v.name.toLowerCase().includes('samantha') || 
      v.name.toLowerCase().includes('karen')
    );
    if (preferredVoice) {
      utterance.voice = preferredVoice;
    }

    utterance.onstart = () => {
      setIsSpeaking(true);
    };

    utterance.onend = () => {
      setIsSpeaking(false);
    };

    utterance.onerror = (e) => {
      console.error("TTS speech error:", e);
      setIsSpeaking(false);
    };

    window.speechSynthesis.speak(utterance);
  };

  // Re-retrieve voices on change
  useEffect(() => {
    const handleVoicesChanged = () => {
      // triggers voice re-resolve
    };
    window.speechSynthesis.addEventListener('voiceschanged', handleVoicesChanged);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', handleVoicesChanged);
    };
  }, []);

  // --- FOCUS LOCK INTERCEPT & WARNINGS ---
  const isFocusLocked = isPomodoroActive && (activePanel === 'chat' || activePanel === 'instagram');
  const lastFocusLockedRef = useRef(false);

  useEffect(() => {
    if (isFocusLocked) {
      if (!lastFocusLockedRef.current) {
        setMood('angry');
        speakText("B-Baka Senpai! Stop slacking off and get back to your focus timer! I'm watching you, so don't you dare slack off!");
        lastFocusLockedRef.current = true;
      }
    } else {
      lastFocusLockedRef.current = false;
    }
  }, [isFocusLocked]);

  // --- REAL-TIME REMINDER SCAVENGING & AUDIBLE SHOUTS ---
  useEffect(() => {
    const checkAlarms = () => {
      const now = new Date().getTime();
      const triggered = [...spokenReminders];
      let didTrigger = false;
      let triggeredRem: Reminder | null = null;

      for (const r of reminders) {
        if (!r.completed && new Date(r.dateTime).getTime() <= now && !triggered.includes(r.id)) {
          triggered.push(r.id);
          triggeredRem = r;
          didTrigger = true;
          break; // alert one at a time
        }
      }

      if (didTrigger && triggeredRem) {
        setSpokenReminders(triggered);
        const timeStr = new Date(triggeredRem.dateTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const speechMsg = `[expression:angry] Oi! Senpai! It is ${timeStr}, you promised you would: "${triggeredRem.text}"! Don't make me drag you there, b-baka! Do it right now!`;
        
        setMood('angry');
        setMessages(prev => [...prev, {
          id: 'alarm-' + triggeredRem!.id + '-' + Date.now() + '-' + Math.random().toString(36).substring(2, 11),
          role: 'model',
          text: speechMsg,
          timestamp: new Date().toISOString(),
          mood: 'angry'
        }]);

        speakText(speechMsg);
        setReminderAlert(triggeredRem);
      }
    };

    const interval = setInterval(checkAlarms, 4000);
    return () => clearInterval(interval);
  }, [reminders, spokenReminders]);

  const handleDismissReminder = (id: string) => {
    setReminders(prev => prev.map(r => r.id === id ? { ...r, completed: true } : r));
    setReminderAlert(null);
  };

  // --- Chat Communication Handler ---
  const handleSendMessage = async (text: string) => {
    // Add user message
    const userMsg: Message = {
      id: Math.random().toString(36).substr(2, 9),
      role: 'user',
      text: text,
      timestamp: new Date().toISOString()
    };

    const updatedMessages = [...messages, userMsg];
    setMessages(updatedMessages);

    // Set Riko to thinking mood
    setMood('thinking');

    // Build chat history for context (up to last 12 messages to prevent bloating)
    const recentHistory = updatedMessages
      .slice(-12)
      .map(m => ({
        role: m.role,
        text: m.text
      }));

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          history: recentHistory.slice(0, -1), // exclude the last added user message because it is sent as "message"
          userApiKey: userApiKey,
          aiProvider: aiProvider,
          aiModel: aiModel,
          highThinking: highThinking
        })
      });

      const data = await response.json();
      const rawText = data.text;

      // Extract expression tag if present
      let finalMood: Mood = 'happy';
      const moodMatch = rawText.match(/^\[expression:([a-z]+)\]/i);
      if (moodMatch) {
        const matchedMood = moodMatch[1].toLowerCase() as Mood;
        if (['happy', 'flustered', 'concerned', 'thinking', 'angry'].includes(matchedMood)) {
          finalMood = matchedMood;
        }
      }

      setMood(finalMood);

      const rikoMsg: Message = {
        id: Math.random().toString(36).substr(2, 9),
        role: 'model',
        text: rawText,
        timestamp: new Date().toISOString(),
        mood: finalMood
      };

      setMessages(prev => [...prev, rikoMsg]);

      // EXP & Level Up Calculation
      const xpGain = 15;
      updateStatsAndCheckLevelUp(xpGain, 1);

      // Speak back
      speakText(rawText);

    } catch (err) {
      console.error("Failed to connect to backend chat:", err);
      setMood('concerned');
      const errorMsg: Message = {
        id: Math.random().toString(36).substr(2, 9),
        role: 'model',
        text: "[expression:concerned] Senpai, I couldn't reach my mind servers! Is the backend server running? Hmph, fix it quickly so we can keep talking!",
        timestamp: new Date().toISOString(),
        mood: 'concerned'
      };
      setMessages(prev => [...prev, errorMsg]);
      speakText(errorMsg.text);
    }
  };

  // --- STATS LEVEL SYSTEM ---
  const updateStatsAndCheckLevelUp = (xpEarned: number, affectionGained: number) => {
    setStats(prev => {
      let newExp = prev.exp + xpEarned;
      let newLevel = prev.level;
      let newAffection = prev.affection + affectionGained;
      const expNeeded = newLevel * 100;

      let leveledUp = false;
      if (newExp >= expNeeded) {
        newLevel += 1;
        newExp = newExp - expNeeded;
        newAffection += 20; // major bonus affection for leveling up
        leveledUp = true;
      }

      if (leveledUp) {
        // Trigger sweet congratulations message
        setTimeout(() => {
          const lvUpText = `[expression:flustered] H-Hmph! It looks like our bond level upgraded to Level ${newLevel}... Don't get any weird ideas, Senpai! It's not like I like you more or anything... b-baka! But thanks for hanging out with me.`;
          setMood('flustered');
          setMessages(msgs => [...msgs, {
            id: 'level-up-' + Date.now() + '-' + Math.random().toString(36).substring(2, 11),
            role: 'model',
            text: lvUpText,
            timestamp: new Date().toISOString(),
            mood: 'flustered'
          }]);
          speakText(lvUpText);
        }, 800);
      }

      return {
        ...prev,
        messagesSent: prev.messagesSent + 1,
        affection: newAffection,
        level: newLevel,
        exp: newExp
      };
    });
  };

  // --- GIFT ITEM HANDLER ---
  const handleGiftItem = (itemKey: string) => {
    let xpGain = 10;
    let affectionGain = 5;
    let giftName = "Strawberry Candy";
    let reaction = "";

    if (itemKey === 'candy') {
      giftName = "🍬 Strawberry Candy";
      xpGain = 12;
      affectionGain = 6;
      reaction = `[expression:happy] Ooh, candy! I-I guess I'll accept it, Senpai! Hmph, strawberry is my absolute favorite, not that you knew that!`;
    } else if (itemKey === 'ramune') {
      giftName = "🥤 Ramune Soda";
      xpGain = 20;
      affectionGain = 12;
      reaction = `[expression:happy] Ah! Ramune! *Pop!* Ahh, so fizzy and refreshing! Hmph, you actually did something useful today, Senpai!`;
    } else if (itemKey === 'donut') {
      giftName = "🍩 Matcha Donut";
      xpGain = 35;
      affectionGain = 18;
      reaction = `[expression:flustered] A matcha donut? For me? W-Why are you treating me so nicely today? B-Baka, are you trying to make me blush? Well... it worked. Hmph!`;
    } else if (itemKey === 'teddy') {
      giftName = "🧸 Cute Teddy Bear";
      xpGain = 60;
      affectionGain = 35;
      reaction = `[expression:flustered] Oh my gosh... a teddy bear! It's so cute! I-I will hug it when you are gone... W-Wait, forget I said that, Senpai! You didn't hear anything! Hmph!`;
    }

    setStats(prev => ({ ...prev, giftsGiven: prev.giftsGiven + 1 }));
    updateStatsAndCheckLevelUp(xpGain, affectionGain);

    // Set immediate expression reaction and speak
    setMood(reaction.includes('flustered') ? 'flustered' : 'happy');
    const giftReactionMsg: Message = {
      id: 'gift-reaction-' + Date.now() + '-' + Math.random().toString(36).substring(2, 11),
      role: 'model',
      text: reaction,
      timestamp: new Date().toISOString(),
      mood: reaction.includes('flustered') ? 'flustered' : 'happy'
    };
    setMessages(prev => [...prev, giftReactionMsg]);
    speakText(reaction);
  };

  const handleCompleteFocusSession = () => {
    // Reward +10 affection, +30 XP
    updateStatsAndCheckLevelUp(30, 10);
    
    // Set mood to flustered
    setMood('flustered');
    
    const congratsMsg = `[expression:flustered] Y-You actually finished the focus session?! S-Senpai... you're not as hopeless as you look. Hmph! Don't look at me like that, I just... wanted you to do well, b-baka! Here is +10 Affection Points and some exp! Keep up the good work!`;
    
    setMessages(prev => [...prev, {
      id: 'pomodoro-congrats-' + Date.now() + '-' + Math.random().toString(36).substring(2, 11),
      role: 'model',
      text: congratsMsg,
      timestamp: new Date().toISOString(),
      mood: 'flustered'
    }]);

    speakText(congratsMsg);
  };

  return (
    <div className="min-h-screen bg-[#07080d] text-white flex flex-col font-sans relative overflow-x-hidden selection:bg-pink-500/35 selection:text-white pb-6">
      {/* Background Anime Ambient Gradients */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-pink-600/5 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-indigo-600/5 rounded-full blur-[100px] pointer-events-none" />

      {/* Elegant HUD Header */}
      <header className="border-b border-gray-900 bg-gray-950/60 backdrop-blur-md sticky top-0 z-50 px-6 py-4">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-pink-500 to-rose-500 flex items-center justify-center shadow-lg shadow-pink-900/30">
              <span className="text-xl font-bold font-sans">🏯</span>
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight bg-gradient-to-r from-pink-400 via-pink-200 to-indigo-300 bg-clip-text text-transparent font-sans">
                Riko AI
              </h1>
              <p className="text-[10px] text-pink-400 font-mono tracking-widest font-bold uppercase">
                Interactive 3D Anime Assistant
              </p>
            </div>
          </div>

          {/* Quick Stats Indicator Banner */}
          <div className="flex items-center gap-4 bg-gray-900/40 px-4 py-2 border border-gray-850 rounded-2xl">
            <div className="flex items-center gap-1.5 text-xs text-gray-400 font-sans">
              <Heart className="h-4 w-4 text-pink-500 fill-pink-500/20" />
              <span>Affection: <strong className="text-pink-400 font-mono">{stats.affection}</strong></span>
            </div>
            <div className="h-4 w-px bg-gray-800" />
            <div className="flex items-center gap-1.5 text-xs text-gray-400 font-sans">
              <Crown className="h-4 w-4 text-indigo-400" />
              <span>Bond Level: <strong className="text-indigo-400 font-mono">{stats.level}</strong></span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Single-Screen Interactive Layout */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 md:px-6 mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        
        {/* ================= LEFT/CENTER COLUMN: 3D ANIME AVATAR ================= */}
        <div className="lg:col-span-5 xl:col-span-5 h-[520px] lg:h-auto min-h-[450px]">
          <RikoAvatar 
            mood={mood} 
            isSpeaking={isSpeaking}
            onAvatarLoaded={() => setIsVrmActive(true)}
          />
        </div>

        {/* ================= RIGHT COLUMN: INTERACTIVE HUD / CONTROL CENTER ================= */}
        <div className="lg:col-span-7 xl:col-span-7 flex flex-col min-h-[500px]">
          
          {/* Deck panel navigation headers */}
          <div className="flex gap-2 mb-3 bg-gray-950/60 p-1 border border-gray-900 rounded-2xl shadow-inner">
            <button
              id="nav-tab-chat"
              onClick={() => setActivePanel('chat')}
              className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 font-sans ${
                activePanel === 'chat'
                  ? 'bg-gradient-to-r from-pink-600 to-indigo-600 border border-pink-500/20 text-white shadow-lg shadow-pink-950/25'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-gray-900/60'
              }`}
            >
              <MessageSquare className="h-4 w-4" />
              <span>AI Chatbot</span>
            </button>
            <button
              id="nav-tab-organizer"
              onClick={() => setActivePanel('organizer')}
              className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 font-sans ${
                activePanel === 'organizer'
                  ? 'bg-gradient-to-r from-pink-600 to-indigo-600 border border-pink-500/20 text-white shadow-lg shadow-pink-950/25'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-gray-900/60'
              }`}
            >
              <ClipboardList className="h-4 w-4" />
              <span>Waifu Organizer</span>
            </button>
            <button
              id="nav-tab-diary"
              onClick={() => setActivePanel('diary')}
              className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 font-sans ${
                activePanel === 'diary'
                  ? 'bg-gradient-to-r from-pink-600 to-indigo-600 border border-pink-500/20 text-white shadow-lg shadow-pink-950/25'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-gray-900/60'
              }`}
            >
              <Heart className="h-4 w-4 text-pink-400 animate-pulse" />
              <span>Secret Diary</span>
            </button>
            <button
              id="nav-tab-instagram"
              onClick={() => setActivePanel('instagram')}
              className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 font-sans ${
                activePanel === 'instagram'
                  ? 'bg-gradient-to-r from-pink-600 to-indigo-600 border border-pink-500/20 text-white shadow-lg shadow-pink-950/25'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-gray-900/60'
              }`}
            >
              <Instagram className="h-4 w-4" />
              <span>Instagram AI</span>
            </button>
            <button
              id="nav-tab-settings"
              onClick={() => setActivePanel('settings')}
              className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 font-sans ${
                activePanel === 'settings'
                  ? 'bg-gradient-to-r from-pink-600 to-indigo-600 border border-pink-500/20 text-white shadow-lg shadow-pink-950/25'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-gray-900/60'
              }`}
            >
              <SettingsIcon className="h-4 w-4" />
              <span>Settings</span>
            </button>
          </div>

          {/* Active Panel Display */}
          <div className="flex-grow min-h-0 relative">
            <AnimatePresence mode="wait">
              {activePanel === 'chat' && (
                <motion.div
                  key="chat-panel"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.15 }}
                  className="h-full"
                >
                  {isFocusLocked ? (
                    <div className="bg-gray-950/80 border border-red-500/30 rounded-2xl p-6 flex flex-col items-center justify-center text-center gap-6 shadow-2xl h-full min-h-[450px]">
                      <div className="relative">
                        <div className="absolute inset-0 bg-red-500/20 blur-xl rounded-full animate-pulse" />
                        <div className="bg-red-950/40 text-red-400 p-4 rounded-full border border-red-500/40 relative z-10">
                          <AlertTriangle className="h-10 w-10 animate-bounce" />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <h3 className="text-lg font-bold text-red-400 font-sans tracking-wide uppercase">
                          💢 FOCUS PROTOCOL ACTIVE!
                        </h3>
                        <p className="text-xs text-gray-400 font-mono">
                          Status: Riko is monitoring you.
                        </p>
                      </div>

                      <div className="bg-gray-900/80 border border-gray-800 p-4 rounded-2xl relative max-w-sm">
                        <div className="absolute -top-2 left-1/2 -translate-x-1/2 border-8 border-transparent border-b-gray-900" />
                        <p className="text-xs text-gray-100 font-sans leading-relaxed italic">
                          "B-Baka Senpai! Stop slacking off and get back to your focus timer! I didn't set that clock just for you to wander around chatting with me! Get back to work right now!"
                        </p>
                      </div>

                      <button
                        id="btn-focus-back-chat"
                        onClick={() => {
                          setActivePanel('organizer');
                          setOrganizerTab('pomodoro');
                        }}
                        className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-red-600 to-pink-600 hover:from-red-500 hover:to-pink-500 border border-red-500/20 text-xs font-bold text-white shadow-lg cursor-pointer transition-all active:scale-95"
                      >
                        🙇‍♂️ I'm Sorry, Riko-chan! Let Me Focus!
                      </button>
                    </div>
                  ) : (
                    <RikoChat
                      messages={messages}
                      onSendMessage={handleSendMessage}
                      isSpeaking={isSpeaking}
                      setIsSpeaking={setIsSpeaking}
                      voiceEnabled={voiceEnabled}
                      setVoiceEnabled={setVoiceEnabled}
                      stats={stats}
                      onGiftItem={handleGiftItem}
                      userName={userName}
                      highThinking={highThinking}
                      setHighThinking={setHighThinking}
                    />
                  )}
                </motion.div>
              )}

              {activePanel === 'organizer' && (
                <motion.div
                  key="organizer-panel"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.15 }}
                  className="h-full"
                >
                  <RikoOrganizer
                    tasks={tasks}
                    setTasks={setTasks}
                    notes={notes}
                    setNotes={setNotes}
                    reminders={reminders}
                    setReminders={setReminders}
                    isPomodoroActive={isPomodoroActive}
                    setIsPomodoroActive={setIsPomodoroActive}
                    organizerTab={organizerTab}
                    setOrganizerTab={setOrganizerTab}
                    onCompleteFocusSession={handleCompleteFocusSession}
                    userApiKey={userApiKey}
                    aiProvider={aiProvider}
                    aiModel={aiModel}
                    highThinking={highThinking}
                  />
                </motion.div>
              )}

              {activePanel === 'diary' && (
                <motion.div
                  key="diary-panel"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.15 }}
                  className="h-full"
                >
                  <RikoDiary
                    stats={stats}
                    setStats={setStats}
                    onSetMood={setMood}
                    onSetSpeaking={setIsSpeaking}
                    userName={userName}
                    userApiKey={userApiKey}
                    aiProvider={aiProvider}
                    aiModel={aiModel}
                    highThinking={highThinking}
                  />
                </motion.div>
              )}

              {activePanel === 'instagram' && (
                <motion.div
                  key="instagram-panel"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.15 }}
                  className="h-full"
                >
                  {isFocusLocked ? (
                    <div className="bg-gray-950/80 border border-red-500/30 rounded-2xl p-6 flex flex-col items-center justify-center text-center gap-6 shadow-2xl h-full min-h-[450px]">
                      <div className="relative">
                        <div className="absolute inset-0 bg-red-500/20 blur-xl rounded-full animate-pulse" />
                        <div className="bg-red-950/40 text-red-400 p-4 rounded-full border border-red-500/40 relative z-10">
                          <AlertTriangle className="h-10 w-10 animate-bounce" />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <h3 className="text-lg font-bold text-red-400 font-sans tracking-wide uppercase">
                          💢 FOCUS PROTOCOL ACTIVE!
                        </h3>
                        <p className="text-xs text-gray-400 font-mono">
                          Status: Riko is monitoring you.
                        </p>
                      </div>

                      <div className="bg-gray-900/80 border border-gray-800 p-4 rounded-2xl relative max-w-sm">
                        <div className="absolute -top-2 left-1/2 -translate-x-1/2 border-8 border-transparent border-b-gray-900" />
                        <p className="text-xs text-gray-100 font-sans leading-relaxed italic">
                          "B-Baka Senpai! Stop slacking off and scrolling through social media! Get back to your focus timer right now, I'm watching you! 💢"
                        </p>
                      </div>

                      <button
                        id="btn-focus-back-ig"
                        onClick={() => {
                          setActivePanel('organizer');
                          setOrganizerTab('pomodoro');
                        }}
                        className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-red-600 to-pink-600 hover:from-red-500 hover:to-pink-500 border border-red-500/20 text-xs font-bold text-white shadow-lg cursor-pointer transition-all active:scale-95"
                      >
                        🙇‍♂️ I'm Sorry, Riko-chan! Let Me Focus!
                      </button>
                    </div>
                  ) : (
                    <RikoInstagram
                      userApiKey={userApiKey}
                      aiProvider={aiProvider}
                      aiModel={aiModel}
                      stats={stats}
                      setStats={setStats}
                      onSetMood={setMood}
                      onSetSpeaking={setIsSpeaking}
                      voiceEnabled={voiceEnabled}
                    />
                  )}
                </motion.div>
              )}

              {activePanel === 'settings' && (
                <motion.div
                  key="settings-panel"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.15 }}
                  className="h-full"
                >
                  <RikoSettings
                    userName={userName}
                    setUserName={setUserName}
                    userApiKey={userApiKey}
                    setUserApiKey={setUserApiKey}
                    stats={stats}
                    voiceEnabled={voiceEnabled}
                    setVoiceEnabled={setVoiceEnabled}
                    isVrmLoaded={isVrmActive}
                    aiProvider={aiProvider}
                    setAiProvider={setAiProvider}
                    aiModel={aiModel}
                    setAiModel={setAiModel}
                    voiceEngine={voiceEngine}
                    setVoiceEngine={setVoiceEngine}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

        </div>
      </main>

      {/* Dynamic Alarm Modal */}
      <AnimatePresence>
        {reminderAlert && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="bg-gray-950 border border-pink-500/40 rounded-2xl max-w-md w-full p-6 shadow-2xl relative"
            >
              <div className="absolute inset-0 bg-pink-500/5 rounded-2xl pointer-events-none" />
              <div className="flex items-start gap-4">
                <div className="bg-pink-950/40 text-pink-400 p-3 rounded-xl border border-pink-500/30">
                  <AlertTriangle className="h-6 w-6 animate-pulse" />
                </div>
                <div className="flex-grow space-y-1">
                  <h4 className="text-sm font-bold text-pink-400 font-sans tracking-wide uppercase">
                    ⏰ Riko's Alarm Alert!
                  </h4>
                  <p className="text-xs text-gray-400 font-mono">
                    Time: {new Date(reminderAlert.dateTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
              </div>

              <div className="my-5 bg-gray-900/80 border border-gray-800 p-4 rounded-xl">
                <p className="text-xs text-gray-400 font-sans mb-1 uppercase font-semibold">Reminder:</p>
                <p className="text-sm text-white font-sans leading-relaxed">
                  "{reminderAlert.text}"
                </p>
              </div>

              <div className="flex gap-3 justify-end relative z-10">
                <button
                  id="btn-dismiss-alarm"
                  onClick={() => handleDismissReminder(reminderAlert.id)}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-pink-600 to-indigo-600 hover:from-pink-500 hover:to-indigo-500 text-xs font-bold text-white shadow-lg cursor-pointer transition-all active:scale-95"
                >
                  🙇‍♂️ Okay! I'll do it right now, Riko!
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
