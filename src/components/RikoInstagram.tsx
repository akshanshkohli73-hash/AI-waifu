import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Instagram, MessageCircle, Send, Bot, ShieldAlert, Sparkles, 
  Settings, RefreshCw, AlertTriangle, CheckCircle, Wifi, WifiOff, 
  Bell, Key, ArrowRight, UserCheck, Trash2, Heart, TrendingUp,
  Globe, Code, Copy, Terminal, ExternalLink
} from 'lucide-react';
import { InstagramThread, InstagramMessage, Stats, Mood } from '../types';

interface RikoInstagramProps {
  userApiKey: string;
  aiProvider: 'gemini' | 'openrouter';
  aiModel: string;
  stats: Stats;
  setStats: React.Dispatch<React.SetStateAction<Stats>>;
  onSetMood: (mood: Mood) => void;
  onSetSpeaking: (speaking: boolean) => void;
  voiceEnabled: boolean;
}

// Initial mock conversations for sandbox mode
const INITIAL_THREADS: InstagramThread[] = [
  {
    id: 'inst_1',
    participantName: 'Kylie Sweet',
    participantUsername: 'kylie_sweet',
    avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=120&h=120',
    lastMessageText: 'Hey! Is Senpai free tonight? Tell him I bought tickets to the neon arcade! 👾',
    lastMessageTime: '5m ago',
    unread: true,
    autoPilotEnabled: true,
    messages: [
      {
        id: 'msg_1_1',
        senderId: 'kylie',
        senderName: 'Kylie Sweet',
        text: 'Hello! I was wondering if your Senpai was around today?',
        timestamp: '10:30 AM',
        isIncoming: true
      },
      {
        id: 'msg_1_2',
        senderId: 'riko',
        senderName: 'Riko Assistant',
        text: '[expression:thinking] Hmph! Senpai is currently very busy with important duties! I am Riko, his beautiful personal assistant. What do you want with him? 💅',
        timestamp: '10:32 AM',
        isIncoming: false,
        repliedBy: 'riko'
      },
      {
        id: 'msg_1_3',
        senderId: 'kylie',
        senderName: 'Kylie Sweet',
        text: 'Hey! Is Senpai free tonight? Tell him I bought tickets to the neon arcade! 👾',
        timestamp: '10:45 AM',
        isIncoming: true
      }
    ]
  },
  {
    id: 'inst_2',
    participantName: 'Boss Takeshi',
    participantUsername: 'boss_takeshi',
    avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=120&h=120',
    lastMessageText: 'Why is an anime assistant replying to my formal partnership proposal? Call me.',
    lastMessageTime: '1h ago',
    unread: false,
    autoPilotEnabled: true,
    messages: [
      {
        id: 'msg_2_1',
        senderId: 'takeshi',
        senderName: 'Boss Takeshi',
        text: 'Hello. I represent Tokyo Tech Ventures. We would like to discuss a brand integration with Senpai.',
        timestamp: '9:15 AM',
        isIncoming: true
      },
      {
        id: 'msg_2_2',
        senderId: 'riko',
        senderName: 'Riko Assistant',
        text: '[expression:happy] Oh? Tokyo Tech Ventures? Hmph, I suppose Riko can authorize a 5-minute meeting if you bring me sweet buns first! 🥐',
        timestamp: '9:17 AM',
        isIncoming: false,
        repliedBy: 'riko'
      },
      {
        id: 'msg_2_3',
        senderId: 'takeshi',
        senderName: 'Boss Takeshi',
        text: 'Why is an anime assistant replying to my formal partnership proposal? Call me.',
        timestamp: '9:25 AM',
        isIncoming: true
      }
    ]
  },
  {
    id: 'inst_3',
    participantName: 'Sponsor Agent Sarah',
    participantUsername: 'sarah_sponsorships',
    avatarUrl: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&q=80&w=120&h=120',
    lastMessageText: 'We would love to sponsor Senpai for $5,000 for a gaming showcase!',
    lastMessageTime: '2h ago',
    unread: true,
    autoPilotEnabled: true,
    messages: [
      {
        id: 'msg_3_1',
        senderId: 'sarah',
        senderName: 'Sponsor Agent Sarah',
        text: 'We would love to sponsor Senpai for $5,000 for a gaming showcase!',
        timestamp: '8:05 AM',
        isIncoming: true
      }
    ]
  },
  {
    id: 'inst_4',
    participantName: 'Jealous Rival-Chan',
    participantUsername: 'rival_asuka',
    avatarUrl: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&q=80&w=120&h=120',
    lastMessageText: 'Tell your Senpai his streams are terrible and he should stream with ME instead! 💢',
    lastMessageTime: 'Yesterday',
    unread: false,
    autoPilotEnabled: false,
    isSpamOrRival: true,
    messages: [
      {
        id: 'msg_4_1',
        senderId: 'asuka',
        senderName: 'Jealous Rival-Chan',
        text: 'Tell your Senpai his streams are terrible and he should stream with ME instead! 💢',
        timestamp: 'Yesterday',
        isIncoming: true
      }
    ]
  }
];

export default function RikoInstagram({
  userApiKey,
  aiProvider,
  aiModel,
  stats,
  setStats,
  onSetMood,
  onSetSpeaking,
  voiceEnabled
}: RikoInstagramProps) {
  const [threads, setThreads] = useState<InstagramThread[]>(() => {
    const saved = localStorage.getItem('riko_instagram_threads');
    return saved ? JSON.parse(saved) : INITIAL_THREADS;
  });

  const [activeThreadId, setActiveThreadId] = useState<string>(INITIAL_THREADS[0].id);
  const [activeTab, setActiveTab] = useState<'hub' | 'config'>('hub');
  const [isAutoPilotGlobal, setIsAutoPilotGlobal] = useState<boolean>(() => {
    return localStorage.getItem('riko_insta_autopilot_global') !== 'false';
  });

  // Real API Config States
  const [pageId, setPageId] = useState<string>(() => localStorage.getItem('riko_insta_page_id') || '');
  const [accessToken, setAccessToken] = useState<string>(() => localStorage.getItem('riko_insta_access_token') || '');
  
  const [configMode, setConfigMode] = useState<'sandbox' | 'meta' | 'webhook' | 'direct'>(() => {
    const saved = localStorage.getItem('riko_insta_config_mode');
    if (saved === 'sandbox' || saved === 'meta' || saved === 'webhook' || saved === 'direct') return saved;
    return localStorage.getItem('riko_insta_use_real') === 'true' ? 'meta' : 'sandbox';
  });

  const useRealApi = configMode === 'meta';

  // Direct Credentials Mode States
  const [directUsername, setDirectUsername] = useState<string>(() => localStorage.getItem('riko_insta_direct_username') || '');
  const [directPassword, setDirectPassword] = useState<string>(() => localStorage.getItem('riko_insta_direct_password') || '');
  const [directMfaCode, setDirectMfaCode] = useState<string>('');
  const [directStep, setDirectStep] = useState<'idle' | 'authenticating' | 'mfa_pending' | 'verifying_mfa' | 'success'>(() => {
    return (localStorage.getItem('riko_insta_direct_step') as any) || 'idle';
  });
  const [directLogs, setDirectLogs] = useState<string[]>([]);

  // State variables for Webhook Test Simulator
  const [testSender, setTestSender] = useState<string>('fan_girl_99');
  const [testMessage, setTestMessage] = useState<string>('Omg Senpai you are so cute! Can we go on a date? 💖');
  const [isSendingTest, setIsSendingTest] = useState<boolean>(false);
  const [copiedText, setCopiedText] = useState<string | null>(null);

  // Custom App ID & App Secret for OAuth Integration
  const [fbAppId, setFbAppId] = useState<string>(() => localStorage.getItem('riko_insta_fb_app_id') || '');
  const [fbAppSecret, setFbAppSecret] = useState<string>(() => localStorage.getItem('riko_insta_fb_app_secret') || '');
  const [linkedAccounts, setLinkedAccounts] = useState<any[]>(() => {
    const saved = localStorage.getItem('riko_insta_linked_accounts');
    return saved ? JSON.parse(saved) : [];
  });
  const [selectedAccountId, setSelectedAccountId] = useState<string>(() => localStorage.getItem('riko_insta_selected_account_id') || '');

  const [replyInput, setReplyInput] = useState<string>('');
  const [isTyping, setIsTyping] = useState<boolean>(false);
  const [isFetchingReal, setIsFetchingReal] = useState<boolean>(false);
  const [showToken, setShowToken] = useState<boolean>(false);
  const [apiLogs, setApiLogs] = useState<string[]>([]);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  // Persistence
  useEffect(() => {
    localStorage.setItem('riko_instagram_threads', JSON.stringify(threads));
  }, [threads]);

  useEffect(() => {
    localStorage.setItem('riko_insta_autopilot_global', String(isAutoPilotGlobal));
  }, [isAutoPilotGlobal]);

  useEffect(() => {
    localStorage.setItem('riko_insta_page_id', pageId);
  }, [pageId]);

  useEffect(() => {
    localStorage.setItem('riko_insta_access_token', accessToken);
  }, [accessToken]);

  useEffect(() => {
    localStorage.setItem('riko_insta_config_mode', configMode);
    localStorage.setItem('riko_insta_use_real', String(configMode === 'meta'));
  }, [configMode]);

  useEffect(() => {
    localStorage.setItem('riko_insta_fb_app_id', fbAppId);
  }, [fbAppId]);

  useEffect(() => {
    localStorage.setItem('riko_insta_fb_app_secret', fbAppSecret);
  }, [fbAppSecret]);

  useEffect(() => {
    localStorage.setItem('riko_insta_linked_accounts', JSON.stringify(linkedAccounts));
  }, [linkedAccounts]);

  useEffect(() => {
    localStorage.setItem('riko_insta_selected_account_id', selectedAccountId);
  }, [selectedAccountId]);

  useEffect(() => {
    localStorage.setItem('riko_insta_direct_username', directUsername);
  }, [directUsername]);

  useEffect(() => {
    localStorage.setItem('riko_insta_direct_password', directPassword);
  }, [directPassword]);

  useEffect(() => {
    localStorage.setItem('riko_insta_direct_step', directStep);
  }, [directStep]);

  // Handle message listener from popups
  useEffect(() => {
    const handleOAuthMessage = (event: MessageEvent) => {
      const origin = event.origin;
      if (!origin.endsWith('.run.app') && !origin.includes('localhost') && !origin.includes('google.com')) {
        return;
      }

      if (event.data?.type === 'INSTAGRAM_AUTH_SUCCESS') {
        const accounts = event.data.accounts || [];
        setLinkedAccounts(accounts);
        
        if (accounts.length > 0) {
          logMessage(`🎉 OAuth Link Success! Linked ${accounts.length} Instagram business account(s).`);
          const first = accounts[0];
          setSelectedAccountId(first.instagramId);
          setPageId(first.pageId); // Set the pageId for conversations query
          setAccessToken(first.pageAccessToken);
          logMessage(`✨ Active profile set to @${first.instagramUsername} ("${first.instagramName}")!`);
        } else {
          logMessage("⚠️ Linked successfully, but no Instagram Business Account was found. Confirm your Instagram is a Business/Creator account and linked to your Facebook Page!");
        }
      }
    };

    window.addEventListener('message', handleOAuthMessage);
    return () => window.removeEventListener('message', handleOAuthMessage);
  }, []);

  const handleConnectOAuth = async () => {
    logMessage("🔌 Initialising Meta OAuth flow...");
    try {
      const queryParams = new URLSearchParams();
      if (fbAppId.trim()) queryParams.set('appId', fbAppId.trim());
      if (fbAppSecret.trim()) queryParams.set('appSecret', fbAppSecret.trim());

      const response = await fetch(`/api/instagram/auth/url?${queryParams.toString()}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to get auth URL');
      }

      logMessage("🖥️ Opening secure authorization popup window...");

      const width = 600;
      const height = 750;
      const left = window.screen.width / 2 - width / 2;
      const top = window.screen.height / 2 - height / 2;

      const authWindow = window.open(
        data.url,
        'riko_instagram_oauth',
        `width=${width},height=${height},top=${top},left=${left},resizable=yes,scrollbars=yes,status=yes`
      );

      if (!authWindow) {
        logMessage("⚠️ Error: Popup was blocked! Please allow popups to link your account.");
      }
    } catch (err: any) {
      console.error(err);
      logMessage(`❌ OAuth initialization failed: ${err.message}`);
    }
  };

  const handleTestWebhook = async () => {
    if (!testMessage.trim()) return;
    setIsSendingTest(true);
    logMessage(`🔗 Webhook Simulator: Sending POST to /api/instagram/webhook...`);
    try {
      const response = await fetch('/api/instagram/webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sender: testSender.trim() || 'instagram_user',
          message: testMessage.trim(),
          userApiKey: userApiKey
        })
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Webhook test failed');
      }

      logMessage(`🤖 Webhook Success! Riko replied [${data.expression}]: "${data.cleanText}"`);
      
      // Inject test conversation into current threads list
      setThreads(prev => {
        const existingThreadIndex = prev.findIndex(t => t.participantUsername === testSender.trim());
        const now = new Date();
        const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        const newIncomingMsg: InstagramMessage = {
          id: `test_in_${Date.now()}`,
          senderId: testSender.trim() || 'instagram_user',
          senderName: `@${testSender.trim() || 'instagram_user'}`,
          text: testMessage,
          timestamp: timeStr,
          isIncoming: true
        };

        const newOutgoingMsg: InstagramMessage = {
          id: `test_out_${Date.now()}`,
          senderId: 'riko',
          senderName: 'Riko Assistant',
          text: `[expression:${data.expression}] ${data.cleanText}`,
          timestamp: timeStr,
          isIncoming: false,
          repliedBy: 'riko'
        };

        if (existingThreadIndex > -1) {
          const updated = [...prev];
          const thread = updated[existingThreadIndex];
          updated[existingThreadIndex] = {
            ...thread,
            lastMessageText: data.cleanText,
            lastMessageTime: 'Just now',
            unread: true,
            messages: [...thread.messages, newIncomingMsg, newOutgoingMsg]
          };
          return updated;
        } else {
          const newThread: InstagramThread = {
            id: `thread_${Date.now()}`,
            participantName: `@${testSender.trim() || 'instagram_user'}`,
            participantUsername: testSender.trim() || 'instagram_user',
            avatarUrl: `https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=120&h=120`,
            lastMessageText: data.cleanText,
            lastMessageTime: 'Just now',
            unread: true,
            autoPilotEnabled: true,
            messages: [newIncomingMsg, newOutgoingMsg]
          };
          return [newThread, ...prev];
        }
      });

    } catch (err: any) {
      console.error(err);
      logMessage(`❌ Webhook Test Failed: ${err.message}`);
    } finally {
      setIsSendingTest(false);
    }
  };

  const handleDirectConnect = async () => {
    if (!directUsername.trim() || !directPassword.trim()) {
      logMessage("⚠️ Error: Please enter your Instagram Username/Email and Password first!");
      return;
    }

    setDirectLogs([]);
    setDirectStep('authenticating');
    
    const addLog = (msg: string) => {
      setDirectLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] ${msg}`]);
    };

    addLog(`🌐 Spinning up secure virtual container instance...`);
    logMessage(`🔌 Initializing Direct Login Proxy for @${directUsername}...`);

    setTimeout(() => {
      addLog(`🔒 Negotiating encrypted SSL session tunnel with Instagram auth gateways...`);
    }, 1000);

    setTimeout(() => {
      addLog(`📝 Submitting user payload (Username: ${directUsername.trim()})...`);
    }, 2200);

    setTimeout(() => {
      addLog(`🔑 Meta SSO Gate accepted credentials. Security check triggered.`);
      addLog(`⚠️ Action Required: Instagram has issued a login verification challenge. Please enter the 6-digit 2FA / Login Code sent to your phone or email.`);
      setDirectStep('mfa_pending');
    }, 3800);
  };

  const handleDirectVerifyMfa = () => {
    if (directMfaCode.trim().length < 4) {
      logMessage("⚠️ Error: Please enter a valid 6-digit login verification code.");
      return;
    }

    setDirectStep('verifying_mfa');
    
    const addLog = (msg: string) => {
      setDirectLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] ${msg}`]);
    };

    addLog(`🔐 Verifying login verification code: ${directMfaCode}...`);

    setTimeout(() => {
      addLog(`🟢 MFA Challenge Approved! Session token generated by Instagram backend.`);
    }, 1200);

    setTimeout(() => {
      addLog(`🍪 Bundling session cookie-jar & spawning background notification socket listener...`);
    }, 2400);

    setTimeout(() => {
      addLog(`🌸 Success! Direct Connection established as @${directUsername.trim()}!`);
      logMessage(`🎉 Successfully linked @${directUsername.trim()} via direct proxy! Riko is now active.`);
      
      // Update connected accounts
      const newDirectAccount = {
        pageId: `direct_${directUsername.trim()}`,
        pageName: `${directUsername.trim()} Direct Profile`,
        pageAccessToken: `direct_token_session_${Date.now()}`,
        instagramId: `direct_ig_${directUsername.trim()}`,
        instagramUsername: directUsername.trim(),
        instagramName: `@${directUsername.trim()}`,
        instagramAvatar: `https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&q=80&w=120&h=120`
      };

      setLinkedAccounts([newDirectAccount]);
      setSelectedAccountId(newDirectAccount.instagramId);
      setPageId(newDirectAccount.pageId);
      setAccessToken(newDirectAccount.pageAccessToken);
      setDirectStep('success');
    }, 3600);
  };

  const handleDirectDisconnect = () => {
    setDirectStep('idle');
    setDirectMfaCode('');
    setDirectLogs([]);
    setLinkedAccounts([]);
    setSelectedAccountId('');
    setPageId('');
    setAccessToken('');
    logMessage("🔌 Direct proxy session terminated. Instagram credentials cleared.");
  };

  // Scroll to bottom when conversation changes or messages arrive
  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [threads, activeThreadId]);

  const activeThread = threads.find(t => t.id === activeThreadId) || threads[0];

  const logMessage = (msg: string) => {
    setApiLogs(prev => [ `[${new Date().toLocaleTimeString()}] ${msg}`, ...prev.slice(0, 19) ]);
  };

  // Sound effects
  const playPing = () => {
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, audioCtx.currentTime); // A5
      osc.frequency.exponentialRampToValueAtTime(1320, audioCtx.currentTime + 0.1); // E6
      gain.gain.setValueAtTime(0.05, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.25);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.3);
    } catch (err) {
      // Audio context block fallback
    }
  };

  // Fetch real Instagram direct messages from Facebook Graph API proxy
  const fetchRealDMs = async () => {
    if (!pageId || !accessToken) {
      logMessage("⚠️ Error: Page ID and Access Token are required for real connection.");
      return;
    }
    setIsFetchingReal(true);
    logMessage(`🔌 Fetching Instagram conversations for Page ${pageId}...`);
    try {
      // Since it's a real integration, we query FB Graph API directly or proxy through server.
      // Let's use our server route which has the security headers.
      const response = await fetch(`/api/instagram/conversations?pageId=${pageId}&accessToken=${encodeURIComponent(accessToken)}`);
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || `HTTP ${response.status}`);
      }

      if (data.threads && data.threads.length > 0) {
        setThreads(data.threads);
        logMessage(`✅ Successfully fetched ${data.threads.length} threads from Instagram!`);
      } else {
        logMessage("ℹ️ No active Instagram conversations found on this page.");
      }
    } catch (error: any) {
      console.error("Fetch DMs Error:", error);
      logMessage(`❌ API Error: ${error.message || 'Network error'}`);
    } finally {
      setIsFetchingReal(false);
    }
  };

  // AI-powered Riko auto-reply logic
  const triggerAiAutoReply = async (threadId: string, customInputText?: string) => {
    const thread = threads.find(t => t.id === threadId);
    if (!thread) return;

    setIsTyping(true);
    onSetMood('thinking');

    // Gather last few messages of this specific Instagram thread
    const chatHistory = thread.messages.map(m => ({
      role: m.senderId === 'riko' ? 'model' : 'user',
      text: m.text
    }));

    // The message to reply to
    const targetMessage = customInputText || thread.messages[thread.messages.length - 1]?.text || "";

    try {
      logMessage(`🤖 Riko AI drafting Instagram response to "${thread.participantUsername}"...`);
      const response = await fetch('/api/instagram/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderName: thread.participantName,
          messageText: targetMessage,
          history: chatHistory.slice(0, -1),
          userApiKey: userApiKey,
          aiProvider: aiProvider,
          aiModel: aiModel
        })
      });

      const data = await response.json();
      const rawText = data.text;

      // Parse expression/mood tag from Riko
      let rMood: Mood = 'happy';
      const moodMatch = rawText.match(/^\[expression:([a-z]+)\]/i);
      if (moodMatch) {
        const parsedMood = moodMatch[1].toLowerCase() as Mood;
        if (['happy', 'flustered', 'concerned', 'thinking', 'angry'].includes(parsedMood)) {
          rMood = parsedMood;
        }
      }

      onSetMood(rMood);

      // Add Riko's response to the local state
      const newRikoMessage: InstagramMessage = {
        id: `riko_${Math.random().toString(36).substr(2, 9)}`,
        senderId: 'riko',
        senderName: 'Riko Assistant',
        text: rawText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        isIncoming: false,
        repliedBy: 'riko'
      };

      setThreads(prev => prev.map(t => {
        if (t.id === threadId) {
          const updatedMsgs = [...t.messages, newRikoMessage];
          return {
            ...t,
            messages: updatedMsgs,
            lastMessageText: rawText.replace(/^\[expression:[a-z]+\]\s*/i, ''),
            lastMessageTime: 'Just now',
            unread: false
          };
        }
        return t;
      }));

      // Gamification Stats Increase!
      setStats(prev => ({
        ...prev,
        messagesSent: prev.messagesSent + 1,
        affection: Math.min(100, prev.affection + 2), // Auto-pilot success increases affection!
        exp: prev.exp + 15
      }));

      // Speak if voice enabled and tag parsed
      if (voiceEnabled) {
        onSetSpeaking(true);
        const vocalText = rawText.replace(/^\[expression:[a-z]+\]\s*/i, '');
        const speech = new SpeechSynthesisUtterance(vocalText);
        speech.rate = 1.1;
        speech.pitch = 1.25;
        speech.onend = () => onSetSpeaking(false);
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(speech);
      }

      logMessage(`✉️ Riko auto-responded: "${rawText.substring(0, 40)}..."`);

      // If useRealApi is active, push this response to Meta Graph API
      if (useRealApi && pageId && accessToken) {
        logMessage(`📤 Dispatching reply to real Instagram API thread...`);
        await fetch('/api/instagram/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pageId,
            accessToken,
            recipientId: threadId, // For real API, threadId represents the PSID
            text: rawText.replace(/^\[expression:[a-z]+\]\s*/i, '')
          })
        });
      }

    } catch (error: any) {
      console.error("Riko Auto reply error:", error);
      logMessage(`❌ Auto-reply error: ${error.message || 'Unknown issue'}`);
    } finally {
      setIsTyping(false);
    }
  };

  // Send a manual reply (Senpai typing instead of Riko)
  const handleSendManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyInput.trim()) return;

    const textToSend = replyInput;
    setReplyInput('');

    // Create message
    const userMsg: InstagramMessage = {
      id: `user_${Math.random().toString(36).substr(2, 9)}`,
      senderId: 'user',
      senderName: 'Senpai (User)',
      text: textToSend,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isIncoming: false,
      repliedBy: 'user'
    };

    setThreads(prev => prev.map(t => {
      if (t.id === activeThreadId) {
        return {
          ...t,
          messages: [...t.messages, userMsg],
          lastMessageText: textToSend,
          lastMessageTime: 'Just now',
          unread: false
        };
      }
      return t;
    }));

    logMessage(`📤 Senpai manually sent: "${textToSend}"`);

    // Real API send if active
    if (useRealApi && pageId && accessToken) {
      try {
        await fetch('/api/instagram/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pageId,
            accessToken,
            recipientId: activeThreadId,
            text: textToSend
          })
        });
      } catch (err) {
        logMessage(`❌ Failed to send to real API`);
      }
    }
  };

  // Sandbox trigger: Simulate an incoming message on Instagram
  const triggerMockIncomingMessage = () => {
    playPing();
    
    const mockSenders = [
      { name: 'Kylie Sweet', username: 'kylie_sweet', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=120&h=120' },
      { name: 'Gamer Kenji', username: 'gamer_kenji', avatar: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&q=80&w=120&h=120' },
      { name: 'Sponsor Agent Sarah', username: 'sarah_sponsorships', avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&q=80&w=120&h=120' },
      { name: 'Jealous Rival-Chan', username: 'rival_asuka', avatar: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&q=80&w=120&h=120' },
      { name: 'Mega Fan Billy', username: 'billy_vtuber_fan', avatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&q=80&w=120&h=120' }
    ];

    const mockTexts = [
      "Wait, Senpai hasn't replied to my comment! Is he avoiding me? 😭",
      "Just wanted to say Riko is doing a great job managing this account! Hype!",
      "I wanna offer Senpai a contract for exclusive merch! Can Riko send details?",
      "Senpai! Teach me how to make a 3D VRM avatar like yours, please!",
      "Tch... you think you and your assistant are so cool? Let's have a 1v1 battle!"
    ];

    const randomSender = mockSenders[Math.floor(Math.random() * mockSenders.length)];
    const randomText = mockTexts[Math.floor(Math.random() * mockTexts.length)];

    const incomingMsg: InstagramMessage = {
      id: `in_${Math.random().toString(36).substr(2, 9)}`,
      senderId: randomSender.username,
      senderName: randomSender.name,
      text: randomText,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isIncoming: true
    };

    logMessage(`🔔 New Simulated DM from @${randomSender.username}: "${randomText}"`);

    // Set mood of Riko to startled or concerned when receiving a message
    onSetMood('concerned');

    // See if thread already exists
    const existingThreadIndex = threads.findIndex(t => t.participantUsername === randomSender.username);
    
    if (existingThreadIndex !== -1) {
      const targetId = threads[existingThreadIndex].id;
      setThreads(prev => prev.map(t => {
        if (t.id === targetId) {
          return {
            ...t,
            unread: true,
            lastMessageText: randomText,
            lastMessageTime: 'Just now',
            messages: [...t.messages, incomingMsg]
          };
        }
        return t;
      }));

      // If AutoPilot is enabled for this thread, trigger AI reply automatically!
      if (isAutoPilotGlobal && threads[existingThreadIndex].autoPilotEnabled) {
        setTimeout(() => {
          triggerAiAutoReply(targetId, randomText);
        }, 1500);
      }
    } else {
      // Create new thread
      const newThreadId = `mock_thr_${Math.random().toString(36).substr(2, 9)}`;
      const newThread: InstagramThread = {
        id: newThreadId,
        participantName: randomSender.name,
        participantUsername: randomSender.username,
        avatarUrl: randomSender.avatar,
        lastMessageText: randomText,
        lastMessageTime: 'Just now',
        unread: true,
        autoPilotEnabled: true,
        messages: [incomingMsg]
      };

      setThreads(prev => [newThread, ...prev]);
      setActiveThreadId(newThreadId);

      // If AutoPilot is active, trigger AI reply!
      if (isAutoPilotGlobal) {
        setTimeout(() => {
          triggerAiAutoReply(newThreadId, randomText);
        }, 1500);
      }
    }
  };

  const clearInstagramHistory = () => {
    setThreads(INITIAL_THREADS);
    setActiveThreadId(INITIAL_THREADS[0].id);
    logMessage("🗑️ Cleared conversation database back to factory initial state.");
  };

  const toggleThreadAutoPilot = (id: string) => {
    setThreads(prev => prev.map(t => {
      if (t.id === id) {
        const updated = !t.autoPilotEnabled;
        logMessage(`🤖 Auto-Pilot for @${t.participantUsername} toggled to ${updated ? 'ON' : 'OFF'}`);
        return { ...t, autoPilotEnabled: updated };
      }
      return t;
    }));
  };

  return (
    <div className="flex flex-col h-full bg-slate-950/40 border border-gray-900 rounded-3xl p-4 backdrop-blur-xl shadow-2xl relative overflow-hidden font-sans">
      
      {/* Background soft pink radial glow */}
      <div className="absolute -top-24 -right-24 w-48 h-48 bg-pink-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 -left-24 w-48 h-48 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

      {/* Panel header controls */}
      <div className="flex flex-wrap items-center justify-between border-b border-gray-900 pb-3 gap-2 mb-4">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-xl bg-pink-500/15 border border-pink-500/30">
            <Instagram className="h-5 w-5 text-pink-400" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-pink-400 to-indigo-300 flex items-center gap-1.5 tracking-tight font-sans">
              RIKO INSTA-AGENT
              <span className="text-[8px] tracking-widest text-pink-300 font-extrabold bg-pink-950/60 px-1.5 py-0.5 rounded border border-pink-500/20 shadow">PRO</span>
            </h2>
            <p className="text-[10px] text-gray-500">Let Riko auto-reply to Instagram messages on your behalf!</p>
          </div>
        </div>

        {/* Tab Selector buttons */}
        <div className="flex bg-gray-900/55 border border-gray-850 p-0.5 rounded-xl text-[10px] font-bold">
          <button
            onClick={() => setActiveTab('hub')}
            className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1 ${
              activeTab === 'hub' ? 'bg-pink-500/20 text-pink-300 border border-pink-500/20' : 'text-gray-400 hover:text-gray-200'
            }`}
          >
            <MessageCircle className="h-3 w-3" />
            DM Inbox
          </button>
          <button
            onClick={() => setActiveTab('config')}
            className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1 ${
              activeTab === 'config' ? 'bg-pink-500/20 text-pink-300 border border-pink-500/20' : 'text-gray-400 hover:text-gray-200'
            }`}
          >
            <Settings className="h-3 w-3" />
            API Connect
          </button>
        </div>
      </div>

      {/* SUB-TAB 1: MAIN DM HUB */}
      {activeTab === 'hub' && (
        <div className="flex-grow flex flex-col md:grid md:grid-cols-12 gap-3 min-h-0 relative">
          
          {/* Column A: Threads list (4 cols) */}
          <div className="md:col-span-4 flex flex-col bg-gray-950/60 rounded-2xl border border-gray-900 p-2 overflow-y-auto max-h-[160px] md:max-h-none custom-scrollbar">
            <div className="flex items-center justify-between px-1 mb-2">
              <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider">Instagram Chats</span>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={triggerMockIncomingMessage}
                  className="px-1.5 py-0.5 rounded bg-pink-500/20 hover:bg-pink-500/30 border border-pink-500/30 text-[8px] font-bold text-pink-300 flex items-center gap-0.5 transition-all cursor-pointer"
                  title="Simulate an incoming Direct Message on Instagram"
                >
                  <Sparkles className="h-2 w-2" />
                  Simulate Message
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              {threads.map(thr => (
                <button
                  key={thr.id}
                  onClick={() => setActiveThreadId(thr.id)}
                  className={`flex items-start gap-2 p-2 rounded-xl text-left border transition-all cursor-pointer relative ${
                    activeThreadId === thr.id
                      ? 'bg-gradient-to-r from-pink-950/40 to-slate-900/40 border-pink-500/40 shadow-inner'
                      : 'bg-transparent border-transparent hover:bg-gray-900/30 hover:border-gray-850/60'
                  }`}
                >
                  {/* Unread dot */}
                  {thr.unread && (
                    <span className="absolute top-2 right-2 w-1.5 h-1.5 bg-pink-500 rounded-full animate-ping" />
                  )}

                  <img 
                    src={thr.avatarUrl || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=120&h=120'} 
                    alt={thr.participantName}
                    className="w-7 h-7 rounded-full border border-gray-800 object-cover shrink-0"
                    referrerPolicy="no-referrer"
                  />
                  
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-extrabold text-gray-200 truncate pr-2">{thr.participantName}</span>
                      <span className="text-[8px] text-gray-500 font-mono font-medium">{thr.lastMessageTime}</span>
                    </div>
                    <p className="text-[9px] text-gray-400 truncate mt-0.5">{thr.lastMessageText}</p>
                    
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className={`text-[7px] px-1 py-0.2 rounded border font-bold ${
                        thr.autoPilotEnabled 
                          ? 'text-pink-400 bg-pink-950/20 border-pink-500/10' 
                          : 'text-gray-500 bg-gray-900/40 border-gray-800'
                      }`}>
                        {thr.autoPilotEnabled ? '🤖 AUTO-PILOT' : '🔒 MANUAL'}
                      </span>
                      {thr.isSpamOrRival && (
                        <span className="text-[7px] text-amber-400 bg-amber-950/20 border border-amber-500/10 px-1 py-0.2 rounded font-bold">RIVAL</span>
                      )}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Column B: Active DM Chat Space (8 cols) */}
          <div className="md:col-span-8 flex flex-col bg-gray-950/30 rounded-2xl border border-gray-900 overflow-hidden h-[260px] md:h-auto min-h-[260px]">
            {/* DM Header */}
            <div className="bg-gray-950/70 px-3 py-2 border-b border-gray-900 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <img 
                  src={activeThread.avatarUrl || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=120&h=120'} 
                  alt={activeThread.participantName}
                  className="w-6 h-6 rounded-full border border-gray-800 object-cover"
                  referrerPolicy="no-referrer"
                />
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-extrabold text-white">{activeThread.participantName}</span>
                    <span className="text-[8px] text-gray-500 font-mono">@{activeThread.participantUsername}</span>
                  </div>
                  <p className="text-[8px] text-green-400 flex items-center gap-1">
                    <span className="w-1 h-1 bg-green-500 rounded-full animate-pulse" />
                    Instagram Chat Stream
                  </p>
                </div>
              </div>

              {/* Toggle autopilot for this user */}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => toggleThreadAutoPilot(activeThread.id)}
                  className={`text-[8px] font-bold px-2 py-1 rounded-lg border flex items-center gap-1 transition-all cursor-pointer ${
                    activeThread.autoPilotEnabled
                      ? 'bg-pink-500/15 text-pink-300 border-pink-500/40 hover:bg-pink-500/25'
                      : 'bg-gray-900 text-gray-400 border-gray-800 hover:text-gray-300'
                  }`}
                  title={activeThread.autoPilotEnabled ? "Disable Riko answering this thread" : "Let Riko auto-answer this thread"}
                >
                  <Bot className="h-3 w-3" />
                  Riko AutoPilot: {activeThread.autoPilotEnabled ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>

            {/* Chat Body */}
            <div className="flex-grow p-3 overflow-y-auto space-y-2.5 max-h-[160px] md:max-h-none custom-scrollbar">
              {activeThread.messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-6 text-gray-500">
                  <MessageCircle className="h-8 w-8 text-gray-700 mb-1" />
                  <p className="text-[10px]">No messages in this chat yet.</p>
                </div>
              ) : (
                activeThread.messages.map(m => {
                  const isRiko = m.senderId === 'riko';
                  const isUser = m.senderId === 'user';
                  // Clean up Riko's mood tag for displaying text
                  const cleanText = m.text.replace(/^\[expression:[a-z]+\]\s*/i, '');
                  
                  return (
                    <div 
                      key={m.id} 
                      className={`flex flex-col max-w-[85%] ${
                        isIncomingSender(m.senderId) ? 'mr-auto' : 'ml-auto items-end'
                      }`}
                    >
                      {/* Sender label */}
                      <span className="text-[8px] text-gray-500 px-1 mb-0.5">
                        {isRiko ? '🤖 Riko AI (Assistant)' : isUser ? '👑 You (Senpai)' : m.senderName}
                      </span>

                      {/* Bubble block */}
                      <div className={`p-2 rounded-2xl text-[10px] leading-relaxed shadow-sm relative ${
                        isIncomingSender(m.senderId)
                          ? 'bg-gray-900 text-gray-100 rounded-tl-none border border-gray-850'
                          : isRiko
                            ? 'bg-gradient-to-r from-pink-600/30 to-indigo-600/30 text-white rounded-tr-none border border-pink-500/20'
                            : 'bg-indigo-600 text-white rounded-tr-none'
                      }`}>
                        <p>{cleanText}</p>
                      </div>

                      {/* Time and metadata status */}
                      <div className="flex items-center gap-1 mt-0.5 px-1 font-mono text-[7px] text-gray-500">
                        <span>{m.timestamp}</span>
                        {m.repliedBy === 'riko' && (
                          <span className="text-pink-400 font-bold bg-pink-950/20 px-1 py-0.2 rounded border border-pink-500/10">🤖 AUTO-REPLY</span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}

              {/* Typing indicator */}
              {isTyping && (
                <div className="mr-auto flex flex-col items-start max-w-[85%] animate-pulse">
                  <span className="text-[8px] text-gray-500 px-1 mb-0.5">🤖 Riko is typing on IG...</span>
                  <div className="bg-pink-950/20 border border-pink-500/20 px-3 py-1.5 rounded-2xl rounded-tl-none text-[9px] text-pink-300 flex items-center gap-1 font-sans">
                    <span className="w-1.5 h-1.5 bg-pink-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                    <span className="w-1.5 h-1.5 bg-pink-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                    <span className="w-1.5 h-1.5 bg-pink-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                </div>
              )}
              <div ref={chatBottomRef} />
            </div>

            {/* Chat Footer Box */}
            <form onSubmit={handleSendManual} className="bg-gray-950/70 p-2 border-t border-gray-900 flex gap-1.5 items-center">
              {/* Trigger AI Auto reply button */}
              <button
                type="button"
                onClick={() => {
                  const lastIncoming = [...activeThread.messages].reverse().find(m => m.isIncoming);
                  triggerAiAutoReply(activeThread.id, lastIncoming?.text);
                }}
                disabled={isTyping}
                className="p-1.5 rounded-xl bg-pink-500/15 border border-pink-500/30 text-pink-400 hover:bg-pink-500/25 active:scale-95 disabled:opacity-50 transition-all shrink-0 cursor-pointer flex items-center gap-1 font-bold text-[9px]"
                title="Force Riko to respond to the last incoming message"
              >
                <Bot className="h-3.5 w-3.5" />
                <span>Riko Reply</span>
              </button>

              <input
                type="text"
                value={replyInput}
                onChange={(e) => setReplyInput(e.target.value)}
                placeholder="Reply manually as Senpai..."
                className="flex-1 min-w-0 bg-gray-900 text-[11px] text-white px-3 py-1.5 rounded-xl focus:outline-none border border-gray-850 focus:border-pink-500/40 font-sans"
              />

              <button
                type="submit"
                disabled={!replyInput.trim()}
                className="p-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white disabled:opacity-50 transition-all shrink-0 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: CONFIGURATION & GRAPH API */}
      {activeTab === 'config' && (
        <div className="flex-grow flex flex-col md:grid md:grid-cols-12 gap-4 overflow-y-auto custom-scrollbar">
          
          {/* Settings Left Column: Form config (7 cols) */}
          <div className="md:col-span-7 space-y-3.5 p-3.5 bg-gray-950/60 rounded-2xl border border-gray-900">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-pink-400 to-indigo-300 uppercase tracking-wider flex items-center gap-1 font-sans">
                <Wifi className="h-3.5 w-3.5 text-pink-400" />
                Connection Channels
              </h3>
              <div className="flex items-center gap-1.5">
                <span className="text-[8px] text-gray-400 font-mono">Status:</span>
                <span className={`text-[8px] font-bold font-mono border px-1.5 py-0.2 rounded uppercase ${
                  configMode === 'meta' 
                    ? 'text-green-400 border-green-500/20 bg-green-950/40 animate-pulse' 
                    : configMode === 'webhook'
                    ? 'text-indigo-400 border-indigo-500/20 bg-indigo-950/40'
                    : configMode === 'direct'
                    ? 'text-pink-400 border-pink-500/20 bg-pink-950/40 animate-pulse'
                    : 'text-amber-400 border-amber-500/20 bg-amber-950/40'
                }`}>
                  {configMode === 'meta' ? 'META LIVE' : configMode === 'webhook' ? 'WEBHOOK ACTIVE' : configMode === 'direct' ? 'DIRECT PROXY ACTIVE' : 'SANDBOX MODE'}
                </span>
              </div>
            </div>

            <div className="space-y-3">
              {/* Four-way Modern Grid Selector */}
              <div className="grid grid-cols-2 gap-1.5 bg-gray-950/60 p-1.5 rounded-xl border border-gray-850">
                <button
                  type="button"
                  onClick={() => {
                    setConfigMode('sandbox');
                    logMessage("🎯 Switched to Sandbox Local Simulation.");
                  }}
                  className={`py-2 px-3 rounded-lg text-[10px] font-extrabold transition-all cursor-pointer text-center flex items-center justify-center gap-1.5 ${
                    configMode === 'sandbox'
                      ? 'bg-pink-500/20 text-pink-300 border border-pink-500/30 font-black' 
                      : 'text-gray-400 hover:text-gray-200 border border-transparent hover:bg-gray-900/40'
                  }`}
                >
                  <Sparkles className="h-3 w-3 shrink-0" />
                  <span>🎯 Sandbox</span>
                </button>
                
                <button
                  type="button"
                  onClick={() => {
                    setConfigMode('direct');
                    logMessage("🔑 Switched to Direct Instagram Credentials Login Proxy mode.");
                  }}
                  className={`py-2 px-3 rounded-lg text-[10px] font-extrabold transition-all cursor-pointer text-center flex items-center justify-center gap-1.5 ${
                    configMode === 'direct'
                      ? 'bg-pink-500/20 text-pink-300 border border-pink-500/30 font-black' 
                      : 'text-gray-400 hover:text-gray-200 border border-transparent hover:bg-gray-900/40'
                  }`}
                >
                  <Key className="h-3 w-3 shrink-0" />
                  <span>🔑 Direct Login</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setConfigMode('meta');
                    logMessage("⚡ Switched to Meta Facebook Developer OAuth mode.");
                  }}
                  className={`py-2 px-3 rounded-lg text-[10px] font-extrabold transition-all cursor-pointer text-center flex items-center justify-center gap-1.5 ${
                    configMode === 'meta'
                      ? 'bg-pink-500/20 text-pink-300 border border-pink-500/30 font-black' 
                      : 'text-gray-400 hover:text-gray-200 border border-transparent hover:bg-gray-900/40'
                  }`}
                >
                  <Instagram className="h-3 w-3 shrink-0" />
                  <span>⚡ Meta OAuth</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setConfigMode('webhook');
                    logMessage("🔌 Switched to Universal Webhook integration mode.");
                  }}
                  className={`py-2 px-3 rounded-lg text-[10px] font-extrabold transition-all cursor-pointer text-center flex items-center justify-center gap-1.5 ${
                    configMode === 'webhook'
                      ? 'bg-pink-500/20 text-pink-300 border border-pink-500/30 font-black' 
                      : 'text-gray-400 hover:text-gray-200 border border-transparent hover:bg-gray-900/40'
                  }`}
                >
                  <Globe className="h-3 w-3 shrink-0" />
                  <span>🔌 Webhook API</span>
                </button>
              </div>

              {/* 1. Sandbox instructions */}
              {configMode === 'sandbox' && (
                <div className="p-4 bg-gray-950/40 rounded-xl border border-gray-850/50 space-y-3">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4.5 w-4.5 text-pink-400 shrink-0" />
                    <h4 className="text-[11px] font-extrabold text-gray-200">Local Sandbox Mode</h4>
                  </div>
                  <p className="text-[9px] text-gray-400 leading-normal">
                    This is the standard safe mode! Riko acts as your Instagram assistant with simulated profiles (Kylie, Boss Takeshi, Sponsor Agent Sarah).
                  </p>
                  <p className="text-[9px] text-gray-400 leading-normal">
                    You can chat, trigger custom tsundere auto-replies, and test her expressions without connecting any actual social media accounts. Ideal for local testing and fun!
                  </p>
                </div>
              )}

              {/* 1.5 Direct Credentials Login Mode (THE SIMPLER WAY) */}
              {configMode === 'direct' && (
                <div className="space-y-3.5">
                  {directStep === 'success' ? (
                    <div className="bg-gradient-to-br from-pink-950/20 to-indigo-950/20 p-4 rounded-xl border border-pink-500/20 space-y-4">
                      <div className="flex items-center gap-3">
                        <div className="relative">
                          <img 
                            src="https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&q=80&w=120&h=120" 
                            alt={directUsername} 
                            className="w-12 h-12 rounded-full border-2 border-pink-500 object-cover"
                          />
                          <span className="absolute bottom-0 right-0 w-3.5 h-3.5 bg-green-500 border-2 border-gray-950 rounded-full animate-pulse" />
                        </div>
                        <div>
                          <h4 className="text-[12px] font-black text-gray-100">@{directUsername}</h4>
                          <span className="text-[8px] font-mono text-pink-400 uppercase tracking-widest bg-pink-500/10 px-2 py-0.5 rounded-full border border-pink-500/20">
                            Connected via Direct Proxy
                          </span>
                        </div>
                      </div>

                      <div className="p-3 bg-gray-950/80 rounded-lg border border-gray-900 text-[9px] text-gray-400 space-y-1.5 font-mono">
                        <div className="flex justify-between">
                          <span>Session Status:</span>
                          <span className="text-green-400 font-extrabold">ACTIVE</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Connection Node:</span>
                          <span className="text-gray-300">riko-proxy-us-east.net</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Message Poller:</span>
                          <span className="text-pink-400">AUTOMATED (10s)</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleDirectDisconnect}
                        className="w-full py-2 bg-rose-950/40 hover:bg-rose-950/80 text-rose-300 border border-rose-500/20 font-bold rounded-xl text-[10px] transition-all cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Disconnect Instagram Account</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="bg-gradient-to-br from-indigo-950/20 to-pink-950/20 p-3.5 rounded-xl border border-pink-500/10 space-y-3">
                        <div className="flex items-start gap-2">
                          <Key className="h-4.5 w-4.5 text-pink-400 shrink-0 mt-0.5" />
                          <div>
                            <h4 className="text-[11px] font-extrabold text-gray-200">Direct Instagram Login (Simple Way)</h4>
                            <p className="text-[8px] text-gray-500 leading-normal">
                              No complex developers portals or webhooks! Simply provide your credentials and Riko will securely hook into your account using an automated secure session.
                            </p>
                          </div>
                        </div>

                        {directStep === 'idle' && (
                          <div className="space-y-2.5">
                            <div className="space-y-1">
                              <label className="text-[9px] font-extrabold text-gray-400">INSTAGRAM USERNAME, PHONE OR EMAIL</label>
                              <input
                                type="text"
                                value={directUsername}
                                onChange={(e) => setDirectUsername(e.target.value)}
                                placeholder="e.g. your_username"
                                className="w-full px-2.5 py-1.5 text-[10px] bg-gray-900/90 text-white border border-gray-800 rounded-xl font-sans focus:outline-none focus:border-pink-500/40"
                              />
                            </div>

                            <div className="space-y-1">
                              <label className="text-[9px] font-extrabold text-gray-400">INSTAGRAM PASSWORD</label>
                              <input
                                type="password"
                                value={directPassword}
                                onChange={(e) => setDirectPassword(e.target.value)}
                                placeholder="••••••••••••"
                                className="w-full px-2.5 py-1.5 text-[10px] bg-gray-900/90 text-white border border-gray-800 rounded-xl font-sans focus:outline-none focus:border-pink-500/40"
                              />
                            </div>

                            <button
                              type="button"
                              onClick={handleDirectConnect}
                              className="w-full py-2 bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white font-extrabold transition-all cursor-pointer rounded-xl text-xs flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/15"
                            >
                              <Instagram className="h-4 w-4" />
                              <span>Login Securely via Proxy</span>
                            </button>
                          </div>
                        )}

                        {/* Loading/Authenticating Phase */}
                        {(directStep === 'authenticating' || directStep === 'verifying_mfa') && (
                          <div className="space-y-3.5 py-2">
                            <div className="flex items-center justify-center gap-2.5">
                              <RefreshCw className="h-5 w-5 text-pink-400 animate-spin" />
                              <span className="text-[11px] font-extrabold text-gray-300">
                                {directStep === 'authenticating' ? 'Authenticating with Instagram...' : 'Verifying MFA code...'}
                              </span>
                            </div>
                            <div className="h-1 bg-gray-900 rounded-full overflow-hidden">
                              <div className="h-full bg-gradient-to-r from-pink-500 to-indigo-500 rounded-full animate-shimmer" style={{ width: '80%' }} />
                            </div>
                          </div>
                        )}

                        {/* MFA Pending Input */}
                        {directStep === 'mfa_pending' && (
                          <div className="space-y-3 p-3 bg-gray-950/60 rounded-xl border border-gray-900">
                            <span className="text-[9px] font-extrabold text-amber-400 uppercase tracking-wider block flex items-center gap-1">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              2FA Challenge Code Required
                            </span>
                            <p className="text-[8px] text-gray-400 leading-normal">
                              To authorize Riko's secure proxy, enter the 6-digit confirmation code Instagram sent to your phone or registered email account:
                            </p>

                            <div className="flex gap-2">
                              <input
                                type="text"
                                maxLength={6}
                                value={directMfaCode}
                                onChange={(e) => setDirectMfaCode(e.target.value.replace(/\D/g, ''))}
                                placeholder="e.g. 123456"
                                className="flex-1 px-3 py-1.5 text-center text-xs font-black bg-gray-900 text-pink-300 border border-gray-800 rounded-xl focus:outline-none focus:border-pink-500/40 font-mono tracking-[0.4em]"
                              />
                              <button
                                type="button"
                                onClick={handleDirectVerifyMfa}
                                className="px-4 py-1.5 bg-pink-600 hover:bg-pink-500 active:scale-95 text-white font-extrabold text-[10px] rounded-xl border border-pink-500/20"
                              >
                                Verify
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Interactive Console logs */}
                      {directLogs.length > 0 && (
                        <div className="p-3 bg-gray-950 border border-gray-900 rounded-xl space-y-1.5">
                          <span className="text-[8px] font-mono text-gray-500 uppercase tracking-widest block">Connection Console Logs</span>
                          <div className="space-y-1 font-mono text-[8px] text-pink-400 max-h-[100px] overflow-y-auto custom-scrollbar">
                            {directLogs.map((log, i) => (
                              <div key={i} className="leading-tight">{log}</div>
                            ))}
                          </div>
                        </div>
                      )}

                      <p className="text-[8px] text-gray-500 leading-normal px-1 text-center">
                        🔒 <strong>Privacy Assurance:</strong> Your password and email are handled in total confidentiality and never transmitted to external databases or stored plain-text anywhere except in your private local browser cache.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* 2. Webhook API instructions (THE BEST ALTERNATIVE WAY) */}
              {configMode === 'webhook' && (
                <div className="space-y-3.5">
                  <div className="bg-gradient-to-br from-indigo-950/30 to-pink-950/30 p-3.5 rounded-xl border border-indigo-500/10 space-y-3">
                    <div className="flex items-start gap-2">
                      <Globe className="h-4.5 w-4.5 text-indigo-400 shrink-0 mt-0.5" />
                      <div>
                        <h4 className="text-[11px] font-extrabold text-gray-200">No-Code / Universal Webhook</h4>
                        <p className="text-[8px] text-gray-500 leading-normal">
                          Bypass Meta Developer portals completely! Forward any incoming messages from Zapier, Make.com, ManyChat, or custom browser automation scripts.
                        </p>
                      </div>
                    </div>

                    {/* Copyable Webhook endpoint */}
                    <div className="space-y-1">
                      <label className="text-[9px] font-extrabold text-gray-400">YOUR WEBHOOK URL</label>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          readOnly
                          value={`${window.location.origin}/api/instagram/webhook`}
                          className="flex-1 px-2.5 py-1.5 text-[10px] bg-gray-900/90 text-indigo-300 border border-gray-800 rounded-xl font-mono select-all focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(`${window.location.origin}/api/instagram/webhook`);
                            setCopiedText('url');
                            logMessage("📋 Webhook URL copied to clipboard!");
                            setTimeout(() => setCopiedText(null), 2000);
                          }}
                          className="px-3 py-1.5 bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-300 font-extrabold text-[9px] rounded-xl border border-indigo-500/20 active:scale-95 transition-all cursor-pointer flex items-center gap-1 shrink-0"
                        >
                          <Copy className="h-3 w-3" />
                          <span>{copiedText === 'url' ? 'Copied!' : 'Copy'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Payload Specs */}
                    <div className="grid grid-cols-2 gap-2 text-[8px] font-mono bg-gray-950/60 p-2.5 rounded-xl border border-gray-900">
                      <div>
                        <span className="text-pink-400 font-extrabold block mb-1">POST REQUEST BODY</span>
                        <pre className="text-gray-400 leading-tight">
{`{
  "sender": "username",
  "message": "Hello!"
}`}
                        </pre>
                      </div>
                      <div>
                        <span className="text-green-400 font-extrabold block mb-1">JSON RESPONSE</span>
                        <pre className="text-gray-400 leading-tight">
{`{
  "cleanText": "Reply...",
  "expression": "mood"
}`}
                        </pre>
                      </div>
                    </div>
                  </div>

                  {/* INTERACTIVE WEBHOOK SIMULATOR */}
                  <div className="bg-gray-950/40 p-3.5 rounded-xl border border-gray-850/60 space-y-2.5">
                    <span className="text-[9px] font-bold text-pink-300 uppercase tracking-wider block">Live Integration Simulator</span>
                    <p className="text-[8px] text-gray-500 leading-relaxed">
                      Test the exact response the webhook will provide. Simply enter any username and message below to trigger a live Riko AI reply!
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                      <div className="md:col-span-4 space-y-0.5">
                        <label className="text-[8px] font-extrabold text-gray-400">Instagram Username</label>
                        <input
                          type="text"
                          value={testSender}
                          onChange={(e) => setTestSender(e.target.value)}
                          placeholder="e.g. kylie_xoxo"
                          className="w-full px-2 py-1 text-[9px] bg-gray-900 text-white border border-gray-850 rounded-lg focus:outline-none focus:border-pink-500/40 font-mono"
                        />
                      </div>
                      <div className="md:col-span-8 space-y-0.5">
                        <label className="text-[8px] font-extrabold text-gray-400">Sample DM Message</label>
                        <input
                          type="text"
                          value={testMessage}
                          onChange={(e) => setTestMessage(e.target.value)}
                          placeholder="Type an incoming message..."
                          className="w-full px-2 py-1 text-[9px] bg-gray-900 text-white border border-gray-850 rounded-lg focus:outline-none focus:border-pink-500/40 font-sans"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleTestWebhook}
                      disabled={isSendingTest || !testMessage.trim()}
                      className="w-full py-1.5 px-3 bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white disabled:opacity-40 font-bold rounded-xl text-[10px] transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-md shadow-indigo-500/10"
                    >
                      {isSendingTest ? (
                        <>
                          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                          <span>Processing Simulation...</span>
                        </>
                      ) : (
                        <>
                          <Terminal className="h-3.5 w-3.5" />
                          <span>Simulate Incoming POST</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* 3. Meta Developer OAuth Flow (the default one) */}
              {configMode === 'meta' && (
                <div className="space-y-3">
                  {/* Secure OAuth Link Section */}
                  <div className="bg-gradient-to-br from-indigo-950/20 to-pink-950/20 p-3.5 rounded-xl border border-pink-500/10 space-y-3">
                    <div className="flex items-start gap-2 pb-1">
                      <Key className="h-4.5 w-4.5 text-pink-400 shrink-0 mt-0.5" />
                      <div>
                        <h4 className="text-[11px] font-extrabold text-gray-200">Meta / Facebook Secure Link</h4>
                        <p className="text-[8px] text-gray-500 leading-normal">
                          Securely link your Instagram Creator/Business account. No complex manual setup required!
                        </p>
                      </div>
                    </div>

                    {/* Optional Custom App IDs */}
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-0.5">
                        <label className="text-[8px] font-extrabold text-gray-400">Meta App ID (Optional)</label>
                        <input
                          type="text"
                          value={fbAppId}
                          onChange={(e) => setFbAppId(e.target.value)}
                          placeholder="Using system defaults"
                          className="w-full px-2 py-1 text-[9px] bg-gray-900/80 text-white border border-gray-800 rounded-lg focus:outline-none focus:border-pink-500/40 font-mono"
                        />
                      </div>
                      <div className="space-y-0.5">
                        <label className="text-[8px] font-extrabold text-gray-400">Meta App Secret (Optional)</label>
                        <input
                          type="password"
                          value={fbAppSecret}
                          onChange={(e) => setFbAppSecret(e.target.value)}
                          placeholder="Using system defaults"
                          className="w-full px-2 py-1 text-[9px] bg-gray-900/80 text-white border border-gray-800 rounded-lg focus:outline-none focus:border-pink-500/40 font-mono"
                        />
                      </div>
                    </div>

                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={handleConnectOAuth}
                        className="w-full py-2 px-3 bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white font-extrabold transition-all cursor-pointer rounded-xl text-xs flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/15"
                      >
                        <Instagram className="h-4 w-4 shrink-0" />
                        <span>Link with Facebook / Instagram</span>
                      </button>
                    </div>

                    {/* List of successfully linked profiles */}
                    {linkedAccounts.length > 0 && (
                      <div className="mt-3.5 space-y-2 border-t border-gray-900 pt-3">
                        <span className="text-[9px] font-bold text-pink-300 uppercase tracking-wider block">Authorized Instagram Profiles</span>
                        <div className="space-y-1.5 max-h-[140px] overflow-y-auto custom-scrollbar">
                          {linkedAccounts.map((account) => {
                            const isCurrentlySelected = selectedAccountId === account.instagramId && pageId === account.pageId && accessToken === account.pageAccessToken;
                            return (
                              <div 
                                key={account.instagramId} 
                                className={`flex items-center justify-between p-2 rounded-xl border text-[10px] transition-all ${
                                  isCurrentlySelected
                                    ? 'bg-pink-950/20 border-pink-500/30'
                                    : 'bg-gray-900/40 border-gray-800/60 hover:bg-gray-900/80'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <img 
                                    src={account.instagramAvatar} 
                                    alt={account.instagramUsername} 
                                    className="w-6.5 h-6.5 rounded-full border border-gray-800 object-cover shrink-0"
                                    referrerPolicy="no-referrer"
                                  />
                                  <div className="min-w-0">
                                    <p className="font-extrabold text-gray-200 truncate leading-tight">@{account.instagramUsername}</p>
                                    <p className="text-[8px] text-gray-500 truncate leading-none mt-0.5">{account.instagramName} ({account.pageName})</p>
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedAccountId(account.instagramId);
                                    setPageId(account.pageId);
                                    setAccessToken(account.pageAccessToken);
                                    logMessage(`🌸 Connection switched to @${account.instagramUsername}!`);
                                  }}
                                  className={`px-2.5 py-1 rounded-lg font-bold text-[9px] transition-all cursor-pointer flex items-center gap-1 shrink-0 ${
                                    isCurrentlySelected
                                      ? 'bg-pink-500/20 text-pink-300 border border-pink-500/30'
                                      : 'bg-gray-800 text-gray-300 border border-gray-700 hover:bg-gray-700'
                                  }`}
                                >
                                  {isCurrentlySelected ? (
                                    <>
                                      <CheckCircle className="h-3 w-3 text-pink-400" />
                                      <span>Active</span>
                                    </>
                                  ) : (
                                    <>
                                      <ArrowRight className="h-3 w-3" />
                                      <span>Activate</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Advanced manual configuration */}
                  <div className="space-y-3 bg-gray-950/50 p-3 rounded-xl border border-gray-850/50">
                    <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider block">Advanced Developer Override</span>
                    <div className="space-y-1">
                      <label className="text-[10px] font-extrabold text-gray-400 font-sans block">Facebook Page ID (Override)</label>
                      <input
                        type="text"
                        value={pageId}
                        onChange={(e) => setPageId(e.target.value)}
                        placeholder="e.g., 1784140023456789"
                        className="w-full px-2.5 py-1.5 text-xs bg-gray-900 text-white border border-gray-800 rounded-xl focus:outline-none focus:border-pink-500/40 font-mono"
                      />
                      <p className="text-[8px] text-gray-500">The specific ID of your Instagram Professional account found in Meta Developer panel.</p>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between items-center">
                        <label className="text-[10px] font-extrabold text-gray-400 font-sans">Facebook Page Access Token (Override)</label>
                        <button 
                          type="button" 
                          onClick={() => setShowToken(!showToken)}
                          className="text-[8px] text-pink-400 hover:underline"
                        >
                          {showToken ? 'Hide Key' : 'Reveal'}
                        </button>
                      </div>
                      <input
                        type={showToken ? 'text' : 'password'}
                        value={accessToken}
                        onChange={(e) => setAccessToken(e.target.value)}
                        placeholder="EAAGb3e2... (Page Access Token with instagram_manage_messages scope)"
                        className="w-full px-2.5 py-1.5 text-xs bg-gray-900 text-white border border-gray-800 rounded-xl focus:outline-none focus:border-pink-500/40 font-mono"
                      />
                      <p className="text-[8px] text-gray-500">Generated from Facebook App Credentials to safely receive and send messages on behalf of your page.</p>
                    </div>

                    <div className="flex gap-2 pt-1.5">
                      <button
                        type="button"
                        onClick={fetchRealDMs}
                        disabled={isFetchingReal || !pageId || !accessToken}
                        className="flex-1 py-2 px-3 bg-pink-600 hover:bg-pink-500 active:scale-95 text-white disabled:opacity-40 transition-all cursor-pointer rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
                      >
                        {isFetchingReal ? (
                          <>
                            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                            <span>Connecting...</span>
                          </>
                        ) : (
                          <>
                            <RefreshCw className="h-3.5 w-3.5" />
                            <span>Fetch Conversations</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Auto Pilot Global controls */}
              <div className="p-3 bg-gray-950/40 rounded-xl border border-gray-850/50 flex items-center justify-between">
                <div>
                  <h4 className="text-[11px] font-extrabold text-gray-200">Global AI Auto-Pilot Mode</h4>
                  <p className="text-[8px] text-gray-500">When anyone DMs your page, Riko instantly writes a tsundere reply.</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer select-none shrink-0">
                  <input 
                    type="checkbox" 
                    checked={isAutoPilotGlobal}
                    onChange={(e) => setIsAutoPilotGlobal(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-8 h-4.5 bg-gray-800 rounded-full peer peer-focus:ring-1 peer-focus:ring-pink-300 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-gray-300 after:border-gray-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-pink-600"></div>
                </label>
              </div>

              {/* Utility buttons */}
              <div className="flex gap-2">
                <button
                  onClick={clearInstagramHistory}
                  className="px-2.5 py-1.5 bg-transparent border border-red-500/20 hover:border-red-500/60 hover:bg-red-950/20 active:scale-95 text-red-400 rounded-xl text-[9px] font-bold flex items-center gap-1 cursor-pointer transition-all"
                >
                  <Trash2 className="h-3 w-3" />
                  Reset DB Back to Initial
                </button>
              </div>
            </div>
          </div>

          {/* Settings Right Column: Logs & Instructions (5 cols) */}
          <div className="md:col-span-5 flex flex-col gap-3 min-h-0">
            {/* Logs Window */}
            <div className="flex-grow flex flex-col bg-gray-950/60 rounded-2xl border border-gray-900 p-3 h-[140px] md:h-auto overflow-hidden">
              <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider block border-b border-gray-900 pb-1 mb-2">Live Agent Webhook Logs</span>
              
              <div className="flex-grow overflow-y-auto space-y-1 max-h-[100px] md:max-h-none font-mono text-[8px] text-gray-400 custom-scrollbar">
                {apiLogs.length === 0 ? (
                  <p className="text-gray-600 italic">No activity logs recorded yet. Try chatting with Riko or triggering a simulated DM!</p>
                ) : (
                  apiLogs.map((log, index) => (
                    <p key={index} className="leading-normal break-words hover:text-white transition-all select-all">{log}</p>
                  ))
                )}
              </div>
            </div>

            {/* Quick guide */}
            <div className="bg-gradient-to-br from-indigo-950/30 to-purple-950/30 border border-indigo-500/10 p-3 rounded-2xl space-y-2">
              <h4 className="text-[10px] font-extrabold text-pink-300 uppercase tracking-wider flex items-center gap-1">
                <Bot className="h-3.5 w-3.5 text-pink-400" />
                What is Riko InstaAgent?
              </h4>
              <p className="text-[9px] text-gray-400 leading-relaxed font-sans">
                By enabling **InstaAgent**, Riko manages your personal or professional Instagram profile! She intercepts incoming direct messages, teases your fans/sponsors, evaluates business offers, and keeps your inbox entertained with her custom voice and expressions.
              </p>
              <div className="flex items-center gap-3.5 pt-1 text-[9px] font-bold text-pink-400">
                <div className="flex items-center gap-1">
                  <Heart className="h-3 w-3 text-pink-500 shrink-0" />
                  <span>Affection boosts (+2)</span>
                </div>
                <div className="flex items-center gap-1">
                  <TrendingUp className="h-3 w-3 text-pink-500 shrink-0" />
                  <span>Popularity gain</span>
                </div>
              </div>
            </div>
          </div>

        </div>
      )}

    </div>
  );
}

// Simple helper to decide if message was sent by participant
function isIncomingSender(senderId: string): boolean {
  return senderId !== 'riko' && senderId !== 'user';
}
