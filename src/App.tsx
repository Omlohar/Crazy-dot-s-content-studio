/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Sparkles, Camera, Upload, Trash2, Copy, Check, Sliders, 
  Video, AlignLeft, Hash, RotateCw, FolderOpen, 
  Flame, Lightbulb, Smile, BookOpen, Laugh, Megaphone, 
  Instagram, Youtube, Facebook, Share2, History, X, LogIn, LogOut, User as UserIcon, Image as ImageIcon, Smartphone, ThumbsUp,
  ExternalLink, Link2, Edit3, ChevronDown, CheckCircle2, AlertCircle, Info, Clock
} from 'lucide-react';
import { 
  auth, db, googleProvider, signInWithPopup, signOut, onAuthStateChanged, 
  collection, addDoc, getDoc, getDocs, setDoc, deleteDoc, doc, query, where, limit, serverTimestamp,
  OperationType, handleFirestoreError, User 
} from './firebase';

interface ScriptPart {
  partNumber: number;
  timeRange: string;
  spokenScript: string;
  visualPrompt: string;
}

interface ContentResult {
  totalDurationLabel?: string;
  visualStyleLock?: string;
  parts?: ScriptPart[];
  script: string;
  caption: string;
  hashtags: string;
  thumbnailIdea: string;
}

interface SavedItem {
  id: string;
  timestamp: string;
  timestampSeconds?: number;
  prompt: string;
  tone: string;
  platform: string;
  language: string;
  content: ContentResult;
}

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [authError, setAuthError] = useState<{ code: string; message: string; hint: string } | null>(null);
  const [selectedImageData, setSelectedImageData] = useState<string | null>(null);
  const [selectedMimeType, setSelectedMimeType] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [userPrompt, setUserPrompt] = useState<string>('');
  
  const [selectedTone, setSelectedTone] = useState<string>('Viral & Energetic');
  const [selectedPlatform, setSelectedPlatform] = useState<string>('Instagram Reels');
  const [selectedLanguage, setSelectedLanguage] = useState<string>('Hindi (शुद्ध हिंदी)');
  const [scriptMode, setScriptMode] = useState<'10s-parts' | '8s-parts' | 'single-8s'>('10s-parts');

  const [loading, setLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<ContentResult | null>(null);
  
  const [partsList, setPartsList] = useState<ScriptPart[]>([]);
  const [totalDurationLabel, setTotalDurationLabel] = useState<string>('');
  const [visualStyleLock, setVisualStyleLock] = useState<string>('');
  const [scriptText, setScriptText] = useState<string>('');
  const [captionText, setCaptionText] = useState<string>('');
  const [hashtagsText, setHashtagsText] = useState<string>('');
  const [thumbnailText, setThumbnailText] = useState<string>('');

  const [customTweak, setCustomTweak] = useState<string>('');
  const [history, setHistory] = useState<SavedItem[]>([]);
  const [showHistoryModal, setShowHistoryModal] = useState<boolean>(false);

  const DEFAULT_NOTEBOOKLM_URL = 'https://notebooklm.google.com/notebook/531991c4-3117-44b2-a86b-9f1458ff749e';
  const [notebookUrl, setNotebookUrl] = useState<string>(() => {
    const saved = localStorage.getItem('crazy_dots_notebooklm_url');
    if (!saved || saved === 'https://notebook.google.com/notebook/531991c4-3117-44b2-a86b-9f1458ff749e') {
      return DEFAULT_NOTEBOOKLM_URL;
    }
    return saved;
  });
  const [isEditingNotebookUrl, setIsEditingNotebookUrl] = useState<boolean>(false);
  const [notebookPromptText, setNotebookPromptText] = useState<string>('');
  const [isNotebookOpen, setIsNotebookOpen] = useState<boolean>(false);

  const [toasts, setToasts] = useState<{ id: number; message: string; type: 'success' | 'error' | 'info' }[]>([]);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const formatPartsToText = (parts: ScriptPart[]) =>
    parts
      .map(
        (p) =>
          `पार्ट ${p.partNumber} (${p.timeRange}) – कॉपी करके डालें\n• बोलने की स्क्रिप्ट: "${p.spokenScript}"\n• विज़ुअल प्रॉम्प्ट: ${p.visualPrompt}`
      )
      .join('\n\n');

  const updatePartField = (index: number, field: 'spokenScript' | 'visualPrompt', value: string) => {
    const updated = partsList.map((item, idx) => (idx === index ? { ...item, [field]: value } : item));
    setPartsList(updated);
    setScriptText(formatPartsToText(updated));
  };

  useEffect(() => {
    if (result) {
      const formatted = `📌 Project: crazy dot's Content Studio (${selectedPlatform} • 9:16 Vertical)
🎯 Tone: ${selectedTone} | Language: ${selectedLanguage}${totalDurationLabel ? ` | ⏱️ ${totalDurationLabel}` : ''}${userPrompt.trim() ? `\n📝 Topic: ${userPrompt.trim()}` : ''}

🎬 STEP-BY-STEP SCENE SCRIPT & 9:16 VISUAL PROMPTS:
${scriptText}

🎨 9:16 THUMBNAIL CONCEPT:
${thumbnailText}

💬 CAPTION:
${captionText}`;
      setNotebookPromptText(formatted);
    } else {
      setNotebookPromptText('');
    }
  }, [result, scriptText, captionText, thumbnailText, totalDurationLabel, selectedPlatform, selectedTone, selectedLanguage, userPrompt]);

  const sanitizeContentForFirestore = (content: ContentResult): ContentResult => {
    const cleanParts: ScriptPart[] = (Array.isArray(content.parts) ? content.parts : [])
      .slice(0, 12)
      .map((p, idx) => ({
        partNumber: Number.isInteger(p.partNumber) ? p.partNumber : idx + 1,
        timeRange: String(p.timeRange || `${idx * 10}–${(idx + 1) * 10} सेकंड`).slice(0, 100),
        spokenScript: String(p.spokenScript || '').slice(0, 3000),
        visualPrompt: String(p.visualPrompt || '').slice(0, 5000),
      }));

    return {
      totalDurationLabel: String(content.totalDurationLabel || '').slice(0, 200),
      visualStyleLock: String(content.visualStyleLock || '').slice(0, 3000),
      parts: cleanParts,
      script: String(content.script || '').slice(0, 30000),
      caption: String(content.caption || '').slice(0, 10000),
      hashtags: String(content.hashtags || '').slice(0, 5000),
      thumbnailIdea: String(content.thumbnailIdea || '').slice(0, 10000),
    };
  };

  // Auth state listener (Auth Readiness Gate)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  // Load Firestore data only after auth is ready
  useEffect(() => {
    if (!authReady) return;
    if (currentUser) {
      fetchUserHistory(currentUser.uid).catch((err) => {
        console.error('History load failed:', err);
        setAuthError({
          code: 'firestore/history-read',
          message: err?.message || 'Firestore read failed',
          hint: 'लॉगिन के बाद क्लाउड हिस्ट्री लोड करने में समस्या आई, लेकिन आप बिना रुके कंटैंट जनरेट कर सकते हैं।',
        });
      });
      fetchUserPreferences(currentUser.uid).catch((err) => {
        console.error('Preferences load failed:', err);
      });
    } else {
      const saved = localStorage.getItem('crazy_dots_history');
      if (saved) {
        try {
          setHistory(JSON.parse(saved));
        } catch (e) {
          console.error(e);
        }
      } else {
        setHistory([]);
      }
    }
  }, [authReady, currentUser?.uid]);

  const getFriendlyAuthError = (err: any) => {
    const code = String(err?.code || '');
    const rawMessage = String(err?.message || 'Unknown Firebase Auth error');
    const host = typeof window !== 'undefined' ? window.location.hostname : '';

    if (code === 'auth/popup-blocked') {
      return {
        code,
        message: rawMessage,
        hint: 'ब्राउज़र ने Google लॉगिन पॉपअप को ब्लॉक कर दिया है। कृपया Pop-up Allow करें या नीचे "नए टैब में खोलकर Login करें" बटन दबाएं।',
      };
    }
    if (code === 'auth/popup-closed-by-user') {
      return {
        code,
        message: rawMessage,
        hint: 'लॉगिन पॉपअप पूरा होने से पहले बंद हो गया। कृपया दोबारा प्रयास करें या नए टैब में खोलकर लॉगिन करें।',
      };
    }
    if (code === 'auth/cancelled-popup-request') {
      return {
        code,
        message: rawMessage,
        hint: 'पहले से एक लॉगिन प्रक्रिया चल रही थी। कृपया एक बार दोबारा "Google Login" दबाएं।',
      };
    }
    if (code === 'auth/unauthorized-domain') {
      return {
        code,
        message: rawMessage,
        hint: `यह डोमेन (${host}) Firebase Authorized Domains में जुड़ा नहीं है। कृपया नीचे से डोमेन कॉपी करके Firebase Console > Authentication > Settings > Authorized domains में जोड़ें।`,
      };
    }
    if (code === 'auth/operation-not-allowed') {
      return {
        code,
        message: rawMessage,
        hint: 'Firebase Console में Google Sign-In चालू नहीं है। कृपया Authentication > Sign-in method में Google को Enable करें।',
      };
    }
    if (
      code === 'auth/operation-not-supported-in-this-environment' ||
      rawMessage.toLowerCase().includes('disallowed_useragent') ||
      rawMessage.toLowerCase().includes('web-storage')
    ) {
      return {
        code: code || 'auth/unsupported-webview',
        message: rawMessage,
        hint: 'इस इन-ऐप ब्राउज़र/एम्बेडेड विंडो में Google Login समर्थित नहीं है। कृपया नीचे "नए टैब में खोलकर Login करें" पर क्लिक करें (Chrome में खोलें)।',
      };
    }
    if (code === 'auth/network-request-failed') {
      return {
        code,
        message: rawMessage,
        hint: 'इंटरनेट कनेक्शन या नेटवर्क की वजह से Firebase से संपर्क नहीं हो सका। कृपया नेटवर्क जांचकर दोबारा प्रयास करें।',
      };
    }
    return {
      code: code || 'auth/error',
      message: rawMessage,
      hint: 'Google लॉगिन में समस्या आ रही है। अगर आप मोबाइल ऐप या प्रीव्यू विंडो के अंदर हैं, तो नीचे "नए टैब में खोलकर Login करें" बटन आज़माएं।',
    };
  };

  const handleGoogleLogin = async () => {
    if (authLoading) return;
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      setAuthError(null);
      showToast('Firebase से सफलतापूर्वक लॉगिन हो गया!', 'success');
    } catch (err: any) {
      console.error('Firebase Login Error:', err);
      const parsed = getFriendlyAuthError(err);
      setAuthError(parsed);
      showToast(`लॉगिन एरर (${parsed.code}): ${parsed.hint}`, 'error');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      setAuthError(null);
      showToast('लॉग आउट हो गए', 'info');
      setHistory([]);
    } catch (err: any) {
      console.error(err);
    }
  };

  const fetchUserPreferences = async (uid: string) => {
    const prefPath = `user_preferences/${uid}`;
    try {
      const docSnap = await getDoc(doc(db, 'user_preferences', uid));
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (typeof data.notebookUrl === 'string' && data.notebookUrl.startsWith('https://')) {
          setNotebookUrl(data.notebookUrl);
          localStorage.setItem('crazy_dots_notebooklm_url', data.notebookUrl);
        }
        if (typeof data.defaultPlatform === 'string' && data.defaultPlatform) {
          setSelectedPlatform(data.defaultPlatform);
        }
        if (typeof data.defaultTone === 'string' && data.defaultTone) {
          setSelectedTone(data.defaultTone);
        }
        if (typeof data.defaultLanguage === 'string' && data.defaultLanguage) {
          setSelectedLanguage(data.defaultLanguage);
        }
        if (
          data.defaultScriptMode === '10s-parts' ||
          data.defaultScriptMode === '8s-parts' ||
          data.defaultScriptMode === 'single-8s'
        ) {
          setScriptMode(data.defaultScriptMode);
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, prefPath);
    }
  };

  const saveUserPreferencesToCloud = async (
    uid: string,
    overrides?: {
      notebookUrl?: string;
      platform?: string;
      tone?: string;
      language?: string;
      scriptMode?: '10s-parts' | '8s-parts' | 'single-8s';
    }
  ) => {
    const prefPath = `user_preferences/${uid}`;
    const rawUrl = (overrides?.notebookUrl ?? notebookUrl).trim() || DEFAULT_NOTEBOOKLM_URL;
    const safeUrl = (rawUrl.startsWith('https://') ? rawUrl : DEFAULT_NOTEBOOKLM_URL).slice(0, 500);
    try {
      await setDoc(doc(db, 'user_preferences', uid), {
        userId: uid,
        notebookUrl: safeUrl,
        defaultPlatform: (overrides?.platform ?? selectedPlatform).slice(0, 100),
        defaultTone: (overrides?.tone ?? selectedTone).slice(0, 100),
        defaultLanguage: (overrides?.language ?? selectedLanguage).slice(0, 100),
        defaultScriptMode: overrides?.scriptMode ?? scriptMode,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, prefPath);
    }
  };

  const fetchUserHistory = async (uid: string) => {
    const historyPath = 'content_history';
    try {
      const q = query(
        collection(db, historyPath),
        where('userId', '==', uid),
        limit(50)
      );
      const querySnapshot = await getDocs(q);
      const items: SavedItem[] = [];
      querySnapshot.forEach((docSnap) => {
        const data = docSnap.data();
        const tsSeconds = data.timestamp?.seconds || 0;
        items.push({
          id: docSnap.id,
          timestamp: data.timestamp ? new Date(tsSeconds * 1000).toLocaleString() : 'Just now',
          timestampSeconds: tsSeconds,
          prompt: data.prompt,
          tone: data.tone,
          platform: data.platform,
          language: data.language || 'Hindi',
          content: data.content
        });
      });
      items.sort((a, b) => (b.timestampSeconds || Number(b.id) || 0) - (a.timestampSeconds || Number(a.id) || 0));
      setHistory(items);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, historyPath);
    }
  };

  const handleDeleteHistoryItem = async (itemId: string) => {
    if (currentUser) {
      const docPath = `content_history/${itemId}`;
      try {
        await deleteDoc(doc(db, 'content_history', itemId));
        setHistory((prev) => prev.filter((item) => item.id !== itemId));
        showToast('हिस्ट्री आइटम हटाया गया!', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, docPath);
      }
    } else {
      const updated = history.filter((item) => item.id !== itemId);
      setHistory(updated);
      localStorage.setItem('crazy_dots_history', JSON.stringify(updated));
      showToast('हिस्ट्री आइटम हटाया गया!', 'info');
    }
  };

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3500);
  };

  const handleFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      showToast('कृपया केवल इमेज फाइल चुनें', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const resultStr = e.target?.result as string;
      const img = new Image();
      img.onload = () => {
        const maxDim = 1280;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.85);
          setPreviewUrl(compressedDataUrl);
          const matches = compressedDataUrl.match(/^data:(image\/[^;]+);base64,(.+)$/);
          if (matches) {
            setSelectedMimeType(matches[1]);
            setSelectedImageData(matches[2]);
          }
          return;
        }
        setPreviewUrl(resultStr);
        const matches = resultStr.match(/^data:(image\/[^;]+);base64,(.+)$/);
        if (matches) {
          setSelectedMimeType(matches[1]);
          setSelectedImageData(matches[2]);
        }
      };
      img.onerror = () => {
        setPreviewUrl(resultStr);
        const matches = resultStr.match(/^data:(image\/[^;]+);base64,(.+)$/);
        if (matches) {
          setSelectedMimeType(matches[1]);
          setSelectedImageData(matches[2]);
        }
      };
      img.src = resultStr;
    };
    reader.readAsDataURL(file);
  };

  const removeImage = () => {
    setSelectedImageData(null);
    setSelectedMimeType(null);
    setPreviewUrl(null);
    if (imageInputRef.current) imageInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text).then(() => {
      showToast(`${label} कॉपी हो गया!`, 'success');
    }).catch(() => {
      showToast('कॉपी करने में विफल', 'error');
    });
  };

  const handleGenerate = async (tweakInstruction?: string) => {
    if (!selectedImageData && !userPrompt.trim() && !tweakInstruction) {
      showToast('कृपया फोटो अपलोड करें या निर्देश लिखें!', 'error');
      return;
    }

    setLoading(true);
    setErrorMessage(null);

    try {
      const payload = JSON.stringify({
        imageData: selectedImageData,
        mimeType: selectedMimeType,
        userPrompt: userPrompt.trim(),
        platform: selectedPlatform,
        tone: selectedTone,
        language: selectedLanguage,
        scriptMode,
        tweakInstruction: tweakInstruction || ''
      });

      const fetchWithTimeout = async () => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 45000);
        try {
          return await fetch('/api/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: payload,
            signal: controller.signal
          });
        } finally {
          clearTimeout(timer);
        }
      };

      let res = await fetchWithTimeout();

      if (res.status === 503) {
        await new Promise((r) => setTimeout(r, 1200));
        res = await fetchWithTimeout();
      }

      const rawText = await res.text();
      let data: any = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        throw new Error(`सर्वर अभी व्यस्त है (${res.status})। कृपया 2 सेकंड बाद दोबारा प्रयास करें।`);
      }

      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }

      const formattedHashtags = Array.isArray(data.hashtags) 
        ? data.hashtags.map((t: string) => (t.startsWith('#') ? t : `#${t}`)).join(' ')
        : (data.hashtags || '');

      const generatedParts: ScriptPart[] = Array.isArray(data.parts) ? data.parts : [];
      const composedScript = generatedParts.length > 0 ? formatPartsToText(generatedParts) : (data.script || '');
      const durationText = data.totalDurationLabel || '';
      const styleLockText = data.visualStyleLock || '';

      const newContent: ContentResult = {
        totalDurationLabel: durationText,
        visualStyleLock: styleLockText,
        parts: generatedParts,
        script: composedScript,
        caption: data.caption || '',
        hashtags: formattedHashtags,
        thumbnailIdea: data.thumbnailIdea || ''
      };

      setResult(newContent);
      setPartsList(generatedParts);
      setTotalDurationLabel(durationText);
      setVisualStyleLock(styleLockText);
      setScriptText(newContent.script);
      setCaptionText(newContent.caption);
      setHashtagsText(newContent.hashtags);
      setThumbnailText(newContent.thumbnailIdea);

      const safePrompt = (userPrompt.trim() || 'Image based post').slice(0, 2000);
      const safeContent = sanitizeContentForFirestore(newContent);
      let savedDocId = Date.now().toString();

      if (currentUser) {
        try {
          const docRef = await addDoc(collection(db, 'content_history'), {
            userId: currentUser.uid,
            prompt: safePrompt,
            tone: selectedTone.slice(0, 100),
            platform: selectedPlatform.slice(0, 100),
            language: selectedLanguage.slice(0, 100),
            scriptMode,
            content: safeContent,
            timestamp: serverTimestamp()
          });
          savedDocId = docRef.id;
          saveUserPreferencesToCloud(currentUser.uid).catch((prefErr) => {
            console.error('Preference sync warning:', prefErr);
          });
        } catch (dbErr) {
          handleFirestoreError(dbErr, OperationType.CREATE, 'content_history');
        }
      }

      const newItem: SavedItem = {
        id: savedDocId,
        timestamp: new Date().toLocaleString(),
        timestampSeconds: Math.floor(Date.now() / 1000),
        prompt: safePrompt,
        tone: selectedTone,
        platform: selectedPlatform,
        language: selectedLanguage,
        content: safeContent
      };

      const updatedHistory = [newItem, ...history.slice(0, 49)];
      setHistory(updatedHistory);
      if (!currentUser) {
        localStorage.setItem('crazy_dots_history', JSON.stringify(updatedHistory));
      }

      if (tweakInstruction) {
        showToast('कंटैंट को नए स्टाइल में री-जनरेट कर दिया गया है!', 'success');
      } else {
        showToast('कंटैंट सफलतापूर्वक जनरेट हो गया!', 'success');
      }
    } catch (err: any) {
      console.error(err);
      const msg = err.message || 'कंटैंट जनरेट नहीं हो सका';
      setErrorMessage(msg);
      showToast(`त्रुटि: ${msg}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  const tones = [
    { label: 'Energetic', icon: Flame, value: 'Viral & Energetic' },
    { label: 'Informative', icon: Lightbulb, value: 'Informative & Professional' },
    { label: 'Casual', icon: Smile, value: 'Casual & Friendly' },
    { label: 'Storytelling', icon: BookOpen, value: 'Storytelling & Emotional' },
    { label: 'Funny', icon: Laugh, value: 'Funny & Humorous' },
    { label: 'Sales/Offer', icon: Megaphone, value: 'Sales & Offer' },
  ];

  const platforms = [
    { label: 'Instagram', icon: Instagram, value: 'Instagram Reels' },
    { label: 'Shorts', icon: Youtube, value: 'YouTube Shorts' },
    { label: 'Facebook', icon: Facebook, value: 'Facebook Reels' },
    { label: 'All Social', icon: Share2, value: 'General Post' },
  ];

  const languages = [
    { label: 'Hindi (हिंदी)', value: 'Hindi (शुद्ध हिंदी)' },
    { label: 'English', value: 'English' },
  ];

  const tweakPresets = [
    { label: '⚡ और तेज (Punchy Clips)', tweak: 'Keep the full story complete in sequential clips, make the narration super punchy and fast-paced' },
    { label: '😂 और मजेदार (Humorous)', tweak: 'Keep the full story complete in sequential clips with witty, relatable humor' },
    { label: '❓ Question Hook से शुरू', tweak: 'Start Part 1 right after the crazy dot\'s welcome with a strong curiosity question hook' },
    { label: '🤠 Desi Swag अंदाज', tweak: 'Keep the full story complete in sequential clips with strong Desi / Rajasthani storytelling swag' },
  ];

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#0b0f19] text-[#f8fafc] font-sans selection:bg-amber-500 selection:text-slate-950">
      
      {/* Toast Notification Container */}
      <div className="fixed top-5 right-5 z-50 flex flex-col gap-2 pointer-events-none">
        {toasts.map(t => (
          <div key={t.id} className={`px-4 py-3 rounded-xl border shadow-xl flex items-center gap-3 text-xs font-medium transform transition-all duration-300 pointer-events-auto max-w-xs sm:max-w-md ${
            t.type === 'success' ? 'bg-emerald-950/90 text-emerald-200 border-emerald-800' :
            t.type === 'error' ? 'bg-red-950/90 text-red-200 border-red-800' :
            'bg-slate-800/90 text-slate-100 border-slate-700'
          }`}>
            {t.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : t.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            ) : (
              <Info className="w-4 h-4 text-blue-400 shrink-0" />
            )}
            <span>{t.message}</span>
          </div>
        ))}
      </div>

      {/* Header Section */}
      <header className="border-b border-slate-800 bg-slate-900/90 sticky top-0 z-40 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-amber-600 via-pink-600 to-purple-600 flex items-center justify-center text-white font-black text-xl shadow-lg">
              C
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight flex items-center gap-2">
                <span>crazy dot's</span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30 font-bold">Content Studio</span>
              </h1>
              <p className="text-xs text-slate-400">Created by <span className="text-amber-400 font-semibold">Pankaj Lohar</span> (X Digital Solution)</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button 
              onClick={() => setShowHistoryModal(true)}
              className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs rounded-xl border border-slate-700 transition flex items-center gap-2 font-semibold shadow"
            >
              <History className="w-4 h-4 text-amber-400" />
              <span>History ({history.length})</span>
            </button>

            {currentUser ? (
              <div className="flex items-center gap-2 bg-slate-800/80 border border-slate-700 rounded-xl px-3 py-1.5">
                {currentUser.photoURL ? (
                  <img src={currentUser.photoURL} alt="User" className="w-6 h-6 rounded-full" />
                ) : (
                  <UserIcon className="w-4 h-4 text-amber-400" />
                )}
                <span className="text-xs font-semibold text-slate-200 hidden sm:inline">{currentUser.displayName || currentUser.email}</span>
                <button 
                  onClick={handleLogout}
                  title="Logout"
                  className="text-slate-400 hover:text-red-400 transition ml-1"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button 
                onClick={handleGoogleLogin}
                disabled={authLoading}
                className="px-3.5 py-2 bg-gradient-to-r from-amber-600 to-pink-600 hover:opacity-95 disabled:opacity-60 text-white text-xs rounded-xl font-bold transition flex items-center gap-2 shadow cursor-pointer"
              >
                {authLoading ? (
                  <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent" />
                ) : (
                  <LogIn className="w-4 h-4" />
                )}
                <span>{authLoading ? 'Logging in...' : 'Google Login'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-grow w-full">
        {authError && (
          <div className="mb-6 bg-red-950/70 border border-red-700/60 rounded-2xl p-4 sm:p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                <div className="space-y-2 text-xs">
                  <div>
                    <p className="font-bold text-red-200 text-sm">Firebase लॉगिन समस्या ({authError.code})</p>
                    <p className="text-red-100/90 mt-1 leading-relaxed">{authError.hint}</p>
                    <p className="text-[11px] text-red-300/70 mt-1 break-all font-mono">{authError.message}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleGoogleLogin}
                      disabled={authLoading}
                      className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-lg transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5" /> दोबारा Login करें
                    </button>
                    <a
                      href={typeof window !== 'undefined' ? window.location.href : '/'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600 font-semibold rounded-lg transition flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-amber-400" /> नए टैब में खोलकर Login करें
                    </a>
                    {authError.code === 'auth/unauthorized-domain' && typeof window !== 'undefined' && (
                      <button
                        type="button"
                        onClick={() => copyToClipboard(window.location.hostname, 'Domain Name')}
                        className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-indigo-500/40 font-semibold rounded-lg transition flex items-center gap-1.5"
                      >
                        <Copy className="w-3.5 h-3.5" /> Domain कॉपी करें ({window.location.hostname})
                      </button>
                    )}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAuthError(null)}
                className="text-red-300 hover:text-white p-1 rounded-lg"
                title="बंद करें"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Left Column: Controls & Input Form */}
          <div className="lg:col-span-5 space-y-6">
            
            {/* Card: Image & Prompt Input */}
            <div className="bg-slate-900/70 backdrop-blur-md border border-slate-800/80 rounded-2xl p-5 sm:p-6 shadow-xl">
              <h2 className="text-lg font-bold text-slate-100 mb-4 flex items-center gap-2">
                <Camera className="w-5 h-5 text-amber-400" />
                <span>1. फोटो या Prompt डालें</span>
              </h2>

              {/* Image Dropzone / Upload Box */}
              <div 
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (e.dataTransfer.files?.[0]) handleFile(e.dataTransfer.files[0]);
                }}
                onClick={() => { if (!previewUrl) imageInputRef.current?.click(); }}
                className="border-2 border-dashed border-slate-700 hover:border-amber-500 rounded-xl p-6 text-center transition cursor-pointer bg-slate-900/50 relative group overflow-hidden min-h-[190px] flex flex-col items-center justify-center"
              >
                <input 
                  type="file" 
                  ref={imageInputRef} 
                  accept="image/*" 
                  className="hidden" 
                  onChange={(e) => { if (e.target.files?.[0]) handleFile(e.target.files[0]); }} 
                />
                <input 
                  type="file" 
                  ref={cameraInputRef} 
                  accept="image/*" 
                  capture="environment" 
                  className="hidden" 
                  onChange={(e) => { if (e.target.files?.[0]) handleFile(e.target.files[0]); }} 
                />

                {!previewUrl ? (
                  <div className="space-y-3">
                    <div className="w-14 h-14 mx-auto rounded-full bg-slate-800 group-hover:bg-amber-950/40 flex items-center justify-center text-slate-400 group-hover:text-amber-400 transition">
                      <Upload className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-slate-200">फोटो यहाँ अपलोड करें या कैमरा चालू करें</p>
                      <p className="text-xs text-slate-400 mt-1">PNG, JPG, WEBP (Auto-Compressed)</p>
                    </div>
                    <div className="flex items-center justify-center gap-3 pt-2">
                      <button 
                        type="button" 
                        onClick={(e) => { e.stopPropagation(); imageInputRef.current?.click(); }}
                        className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs rounded-lg border border-slate-700 transition flex items-center gap-1.5"
                      >
                        <FolderOpen className="w-3.5 h-3.5 text-amber-400" /> Gallery
                      </button>
                      <button 
                        type="button" 
                        onClick={(e) => { e.stopPropagation(); cameraInputRef.current?.click(); }}
                        className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-pink-400 text-xs rounded-lg border border-slate-700 transition flex items-center gap-1.5"
                      >
                        <Camera className="w-3.5 h-3.5" /> Camera
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="relative w-full h-full flex flex-col items-center">
                    <img src={previewUrl} alt="Selected Preview" className="max-h-56 object-contain rounded-lg border border-slate-700 shadow-lg" />
                    <button 
                      type="button" 
                      onClick={(e) => { e.stopPropagation(); removeImage(); }}
                      className="mt-3 px-3 py-1.5 bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/40 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> फोटो हटाएं
                    </button>
                  </div>
                )}
              </div>

              {/* Additional Prompt Context */}
              <div className="mt-4">
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
                  मुख्य निर्देश (Topic / Special Offer)
                </label>
                <textarea 
                  rows={2} 
                  value={userPrompt}
                  onChange={(e) => setUserPrompt(e.target.value)}
                  placeholder="उदा: 20% डिस्काउंट ऑफर, दिवाली स्पेशल पोस्ट, नए प्रोडक्ट का लॉन्च..." 
                  className="w-full bg-slate-950/70 text-slate-200 placeholder-slate-500 text-sm rounded-xl p-3 border border-slate-700 focus:outline-none focus:border-amber-500 resize-none"
                />
              </div>
            </div>

            {/* Card: AI Options & Settings */}
            <div className="bg-slate-900/70 backdrop-blur-md border border-slate-800/80 rounded-2xl p-5 sm:p-6 shadow-xl space-y-5">
              <h2 className="text-lg font-bold text-slate-100 mb-2 flex items-center gap-2">
                <Sliders className="w-5 h-5 text-purple-400" />
                <span>2. कंटैंट का अंदाज चुनिए</span>
              </h2>

              {/* Tone Selection */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">Tone</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {tones.map((t) => {
                    const isSelected = selectedTone === t.value;
                    return (
                      <button
                        key={t.value}
                        type="button"
                        onClick={() => setSelectedTone(t.value)}
                        className={`px-2.5 py-2 text-xs font-semibold rounded-xl text-center transition flex items-center justify-center gap-1.5 border ${
                          isSelected 
                            ? 'bg-amber-600/30 border-amber-500 text-amber-300 shadow-md' 
                            : 'bg-slate-800 border-slate-700 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <t.icon className={`w-3.5 h-3.5 ${isSelected ? 'text-amber-400' : 'text-slate-400'}`} />
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Platform Selection */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">Platform (9:16 Optimized)</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {platforms.map((p) => {
                    const isSelected = selectedPlatform === p.value;
                    return (
                      <button
                        key={p.value}
                        type="button"
                        onClick={() => setSelectedPlatform(p.value)}
                        className={`px-2 py-2 text-xs font-semibold rounded-xl text-center transition flex items-center justify-center gap-1.5 border ${
                          isSelected 
                            ? 'bg-pink-600/30 border-pink-500 text-pink-300 shadow-md' 
                            : 'bg-slate-800 border-slate-700 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <p.icon className={`w-3.5 h-3.5 ${isSelected ? 'text-pink-400' : 'text-slate-400'}`} />
                        <span>{p.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Language Selector */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">भाषा (Language)</label>
                <div className="grid grid-cols-2 gap-2">
                  {languages.map((l) => {
                    const isSelected = selectedLanguage === l.value;
                    return (
                      <button
                        key={l.value}
                        type="button"
                        onClick={() => setSelectedLanguage(l.value)}
                        className={`px-3 py-2 text-xs font-semibold rounded-xl text-center transition border ${
                          isSelected 
                            ? 'bg-purple-600/30 border-purple-500 text-purple-300 shadow-md' 
                            : 'bg-slate-800 border-slate-700 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        {l.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Auto-Duration Scene-by-Scene Clip Format Selector */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                  <span>वीडियो क्लिप पैटर्न (Auto Story • 9:16 Ratio)</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setScriptMode('10s-parts')}
                    className={`px-3 py-2 text-xs font-semibold rounded-xl text-center transition border ${
                      scriptMode === '10s-parts'
                        ? 'bg-amber-600/30 border-amber-500 text-amber-300 shadow-md'
                        : 'bg-slate-800 border-slate-700 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    🎬 10-10s Parts (Auto)
                  </button>
                  <button
                    type="button"
                    onClick={() => setScriptMode('8s-parts')}
                    className={`px-3 py-2 text-xs font-semibold rounded-xl text-center transition border ${
                      scriptMode === '8s-parts'
                        ? 'bg-amber-600/30 border-amber-500 text-amber-300 shadow-md'
                        : 'bg-slate-800 border-slate-700 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    ⏱️ 8-8s Parts (Auto)
                  </button>
                  <button
                    type="button"
                    onClick={() => setScriptMode('single-8s')}
                    className={`px-3 py-2 text-xs font-semibold rounded-xl text-center transition border ${
                      scriptMode === 'single-8s'
                        ? 'bg-amber-600/30 border-amber-500 text-amber-300 shadow-md'
                        : 'bg-slate-800 border-slate-700 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    ⚡ सिर्फ 8s (1 Clip)
                  </button>
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5">
                  AI खुद तय करेगा कि पूरी कहानी/विषय कितने पार्ट्स में पूरा होगा — हर पार्ट में अलग बोलने की स्क्रिप्ट और 9:16 विज़ुअल प्रॉम्प्ट मिलेगा।
                </p>
              </div>

              {/* Generate Button */}
              <button 
                onClick={() => handleGenerate()}
                disabled={loading}
                className="w-full py-3.5 rounded-xl text-white font-bold text-base bg-gradient-to-r from-amber-600 via-pink-600 to-purple-600 hover:opacity-95 shadow-lg flex items-center justify-center gap-2 cursor-pointer mt-2 transition transform active:scale-95 disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <div className="animate-spin rounded-full h-5 w-5 border-2 border-white border-t-transparent" />
                    <span>AI जनरेट हो रहा है...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-5 h-5 text-amber-300" />
                    <span>AI Content जनरेट करें</span>
                  </>
                )}
              </button>
            </div>

          </div>

          {/* Right Column: Output & Modification Tools */}
          <div className="lg:col-span-7 space-y-6">
            
            {/* Results Container */}
            <div className="bg-slate-900/70 backdrop-blur-md border border-slate-800/80 rounded-2xl p-5 sm:p-6 shadow-xl flex flex-col justify-between min-h-[500px]">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800 mb-6">
                  <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
                    <AlignLeft className="w-5 h-5 text-amber-400" />
                    <span>जनरेटेड कंटैंट (9:16 Thumbnail & Script)</span>
                  </h2>
                  {result && (
                    <button 
                      onClick={() => {
                        const fullContent = `--- VIDEO SCRIPT ---\n${scriptText}\n\n--- CAPTION ---\n${captionText}\n\n--- 9:16 VERTICAL THUMBNAIL CONCEPT ---\n${thumbnailText}\n\n--- HASHTAGS ---\n${hashtagsText}`;
                        copyToClipboard(fullContent, 'सब कंटैंट');
                      }}
                      className="text-xs bg-slate-800 hover:bg-slate-700 text-amber-400 border border-amber-500/40 px-3 py-1.5 rounded-lg font-semibold transition flex items-center gap-1.5 shadow"
                    >
                      <Copy className="w-3.5 h-3.5" /> सब कॉपी करें
                    </button>
                  )}
                </div>

                {/* Error Banner */}
                {errorMessage && !loading && (
                  <div className="mb-5 p-4 rounded-xl bg-red-950/70 border border-red-700/60 text-red-200 text-xs flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-bold text-red-300">कंटैंट जनरेट करने में समस्या आई:</p>
                      <p>{errorMessage}</p>
                    </div>
                  </div>
                )}

                {/* Initial Placeholder State */}
                {!result && !loading && (
                  <div className="py-20 text-center space-y-4">
                    <div className="w-20 h-20 mx-auto rounded-full bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-600">
                      <Sparkles className="w-8 h-8 text-amber-500/60 animate-pulse" />
                    </div>
                    <div className="max-w-sm mx-auto space-y-1">
                      <h3 className="text-slate-300 font-semibold">कोई कंटैंट जनरेट नहीं हुआ है</h3>
                      <p className="text-xs text-slate-500">बाईं ओर फोटो या टॉपिक डालें और "AI Content जनरेट करें" पर क्लिक करें।</p>
                    </div>
                  </div>
                )}

                {/* Loading State */}
                {loading && (
                  <div className="py-20 text-center space-y-4">
                    <div className="inline-block animate-spin rounded-full h-12 w-12 border-4 border-amber-400 border-t-transparent"></div>
                    <p className="text-sm font-medium text-slate-300 animate-pulse">Gemini AI विश्लेषण कर रहा है और 9:16 थंबनेल तैयार कर रहा है...</p>
                    <p className="text-xs text-slate-500">स्क्रिप्ट, कैप्शन और वर्टिकल थंबनेल कॉन्सेप्ट लिखे जा रहे हैं।</p>
                  </div>
                )}

                {/* Results Display Area */}
                {result && !loading && (
                  <div className="space-y-6">
                    
                    {/* 1. Scene-by-Scene Copyable Parts + Spoken Script & 9:16 Visual Prompts */}
                    <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 relative shadow-inner space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="space-y-1">
                          <h3 className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-2 flex-wrap">
                            <Video className="w-3.5 h-3.5" />
                            <span>पार्ट-बाय-पार्ट वीडियो स्क्रिप्ट और 9:16 विज़ुअल प्रॉम्प्ट</span>
                          </h3>
                          <div className="flex flex-wrap items-center gap-2">
                            {totalDurationLabel && (
                              <span className="text-[11px] px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/30 font-semibold">
                                ⏱️ {totalDurationLabel}
                              </span>
                            )}
                            <span className="text-[11px] px-2 py-0.5 rounded-md bg-teal-500/15 text-teal-300 border border-teal-500/30 font-semibold">
                              📱 9:16 Vertical Ratio
                            </span>
                          </div>
                        </div>
                        <button 
                          onClick={() => copyToClipboard(scriptText, 'पूरी स्क्रिप्ट व प्रॉम्प्ट')}
                          className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs rounded-lg border border-slate-700 transition flex items-center gap-1 font-semibold"
                        >
                          <Copy className="w-3.5 h-3.5" /> सभी पार्ट्स कॉपी करें
                        </button>
                      </div>

                      {partsList.length > 0 ? (
                        <div className="space-y-4">
                          {visualStyleLock && (
                            <div className="bg-sky-950/30 border border-sky-500/30 rounded-xl px-3.5 py-2.5 text-[11px] text-sky-200/90 leading-relaxed">
                              <span className="font-bold text-sky-300">🎨 जॉइंट वीडियो स्टाइल लॉक (सभी पार्ट्स में एक जैसा लुक): </span>
                              <span>{visualStyleLock}</span>
                            </div>
                          )}

                          {partsList.map((part, idx) => (
                            <div
                              key={idx}
                              className="bg-slate-900/80 border border-slate-800 hover:border-amber-500/40 rounded-xl p-3.5 sm:p-4 space-y-3 transition"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2.5">
                                <span className="text-xs sm:text-sm font-bold text-amber-300">
                                  पार्ट {part.partNumber} ({part.timeRange}) – कॉपी करके डालें
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    copyToClipboard(
                                      `Visual Prompt (9:16): ${part.visualPrompt}\n\nSpoken Dialogue: "${part.spokenScript}"`,
                                      `पार्ट ${part.partNumber}`
                                    )
                                  }
                                  className="px-2.5 py-1 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-[11px] font-semibold rounded-lg border border-amber-500/30 transition flex items-center gap-1"
                                >
                                  <Copy className="w-3 h-3" /> पूरा पार्ट {part.partNumber} Copy
                                </button>
                              </div>

                              {/* Spoken Script */}
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">
                                    🎙️ बोलने की स्क्रिप्ट
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => copyToClipboard(part.spokenScript, `पार्ट ${part.partNumber} स्क्रिप्ट`)}
                                    className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] rounded border border-slate-700 transition flex items-center gap-1"
                                  >
                                    <Copy className="w-3 h-3" /> Copy स्क्रिप्ट
                                  </button>
                                </div>
                                <textarea
                                  rows={2}
                                  value={part.spokenScript}
                                  onChange={(e) => updatePartField(idx, 'spokenScript', e.target.value)}
                                  className="w-full bg-slate-950/90 text-slate-100 text-xs sm:text-sm rounded-lg p-2.5 border border-slate-800 focus:outline-none focus:border-emerald-500 resize-y leading-relaxed"
                                />
                              </div>

                              {/* Visual Prompt */}
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-bold text-sky-400 uppercase tracking-wider">
                                    🎥 विज़ुअल प्रॉम्प्ट (9:16 Video Tool Prompt)
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => copyToClipboard(part.visualPrompt, `पार्ट ${part.partNumber} विज़ुअल प्रॉम्प्ट`)}
                                    className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] rounded border border-slate-700 transition flex items-center gap-1"
                                  >
                                    <Copy className="w-3 h-3" /> Copy विज़ुअल
                                  </button>
                                </div>
                                <textarea
                                  rows={3}
                                  value={part.visualPrompt}
                                  onChange={(e) => updatePartField(idx, 'visualPrompt', e.target.value)}
                                  className="w-full bg-slate-950/90 text-sky-200 text-xs rounded-lg p-2.5 border border-slate-800 focus:outline-none focus:border-sky-500 resize-y leading-relaxed"
                                />
                              </div>
                            </div>
                          ))}

                          {/* Full Joined Voiceover Preview */}
                          <div className="bg-emerald-950/20 border border-emerald-500/30 rounded-xl p-3.5 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-bold text-emerald-300">
                                🔗 पूरा जॉइंट स्क्रिप्ट एक साथ (जोड़ने के बाद ऐसा बोला जाएगा):
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  copyToClipboard(
                                    partsList.map((p) => p.spokenScript).join(' '),
                                    'पूरी जॉइंट स्क्रिप्ट'
                                  )
                                }
                                className="px-2.5 py-1 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 text-[11px] font-semibold rounded-lg border border-emerald-500/30 transition flex items-center gap-1"
                              >
                                <Copy className="w-3 h-3" /> पूरी स्क्रिप्ट Copy
                              </button>
                            </div>
                            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed bg-slate-950/60 p-3 rounded-lg border border-slate-800/80">
                              {partsList.map((p) => p.spokenScript).join(' ')}
                            </p>
                          </div>

                          {/* Easy Step-by-Step Workflow Guide */}
                          <div className="bg-amber-950/20 border border-amber-500/30 rounded-xl p-3.5 text-xs text-slate-300 space-y-1.5">
                            <p className="font-bold text-amber-300">📌 एक-एक करके वीडियो बनाने का आसान तरीका:</p>
                            <ul className="list-disc list-inside space-y-1 text-slate-300/90">
                              <li>पहले <strong>पार्ट 1</strong> की स्क्रिप्ट व विज़ुअल प्रॉम्प्ट वीडियो टूल में डालें और पहला क्लिप निकाल लें।</li>
                              <li>इसी तरह क्रम से <strong>पार्ट 2, पार्ट 3{partsList.length > 3 ? ` ... पार्ट ${partsList.length}` : ''}</strong> तक हर क्लिप अलग-अलग जनरेट करें।</li>
                              <li>सभी क्लिप तैयार होने के बाद उन्हें क्रम (1, 2, 3...) में जोड़कर 9:16 का पूरा वीडियो बना लें।</li>
                            </ul>
                          </div>
                        </div>
                      ) : (
                        <textarea 
                          rows={6} 
                          value={scriptText}
                          onChange={(e) => setScriptText(e.target.value)}
                          className="w-full bg-slate-900/90 text-slate-100 text-sm rounded-lg p-3 border border-slate-800 focus:outline-none focus:border-amber-500 resize-y leading-relaxed"
                        />
                      )}
                    </div>

                    {/* 2. Caption */}
                    <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 relative shadow-inner">
                      <div className="flex items-center justify-between mb-2">
                        <h3 className="text-xs font-bold text-pink-400 uppercase tracking-wider flex items-center gap-2">
                          <AlignLeft className="w-3.5 h-3.5" /> Catchy Caption (आप बदलाव कर सकते हैं)
                        </h3>
                        <button 
                          onClick={() => copyToClipboard(captionText, 'Caption')}
                          className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded-lg border border-slate-700 transition flex items-center gap-1"
                        >
                          <Copy className="w-3.5 h-3.5" /> Copy
                        </button>
                      </div>
                      <textarea 
                        rows={4} 
                        value={captionText}
                        onChange={(e) => setCaptionText(e.target.value)}
                        className="w-full bg-slate-900/90 text-slate-100 text-sm rounded-lg p-3 border border-slate-800 focus:outline-none focus:border-pink-500 resize-y leading-relaxed"
                      />
                    </div>

                    {/* 3. 9:16 Vertical Thumbnail Concept & Footer Branding */}
                    <div className="bg-slate-950/80 border border-teal-500/30 rounded-xl p-4 relative shadow-inner">
                      <div className="flex items-center justify-between mb-2">
                        <h3 className="text-xs font-bold text-teal-400 uppercase tracking-wider flex items-center gap-2">
                          <Smartphone className="w-3.5 h-3.5" /> 9:16 Vertical Thumbnail Concept & Footer Branding (रेश्यो 9:16)
                        </h3>
                        <button 
                          onClick={() => copyToClipboard(thumbnailText, '9:16 Thumbnail Concept')}
                          className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded-lg border border-slate-700 transition flex items-center gap-1"
                        >
                          <Copy className="w-3.5 h-3.5" /> Copy
                        </button>
                      </div>
                      <div className="mb-2 text-[11px] text-teal-300/80 bg-teal-950/30 border border-teal-900/40 px-2.5 py-1.5 rounded-md flex items-center justify-between gap-2 flex-wrap">
                        <span>💡 9:16 वर्टिकल थंबनेल लेआउट + नीचे ब्रांडिंग लाइन:</span>
                        <span className="bg-teal-900/60 text-teal-200 px-2 py-0.5 rounded text-[10px] font-semibold flex items-center gap-1">
                          <ThumbsUp className="w-3 h-3 text-amber-400" /> 👍 वीडियो अच्छी लगे तो हमें लाइक करें, कमेंट करें, शेयर करें - crazy dot's
                        </span>
                      </div>
                      <textarea 
                        rows={4} 
                        value={thumbnailText}
                        onChange={(e) => setThumbnailText(e.target.value)}
                        className="w-full bg-slate-900/90 text-teal-200 text-xs rounded-lg p-3 border border-slate-800 focus:outline-none focus:border-teal-500 resize-y leading-relaxed"
                      />
                    </div>

                    {/* 4. Hashtags */}
                    <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 relative shadow-inner">
                      <div className="flex items-center justify-between mb-2">
                        <h3 className="text-xs font-bold text-purple-400 uppercase tracking-wider flex items-center gap-2">
                          <Hash className="w-3.5 h-3.5" /> Viral Hashtags (आप बदलाव कर सकते हैं)
                        </h3>
                        <button 
                          onClick={() => copyToClipboard(hashtagsText, 'Hashtags')}
                          className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded-lg border border-slate-700 transition flex items-center gap-1"
                        >
                          <Copy className="w-3.5 h-3.5" /> Copy
                        </button>
                      </div>
                      <textarea 
                        rows={3} 
                        value={hashtagsText}
                        onChange={(e) => setHashtagsText(e.target.value)}
                        className="w-full bg-slate-900/90 text-purple-300 text-xs font-mono rounded-lg p-3 border border-slate-800 focus:outline-none focus:border-purple-500 resize-y leading-relaxed"
                      />
                    </div>

                  </div>
                )}
              </div>

              {/* Regeneration & Custom Tweak Bar */}
              {result && (
                <div className="border-t border-slate-800 pt-5 mt-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                      <RotateCw className="w-4 h-4 text-amber-400" />
                      <span>पसंद नहीं आया? दूसरा स्टाइल ट्राइ करें</span>
                    </h4>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {tweakPresets.map((tp, idx) => (
                      <button 
                        key={idx}
                        type="button" 
                        onClick={() => {
                          setCustomTweak(tp.tweak);
                          handleGenerate(tp.tweak);
                        }}
                        className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-xs rounded-lg transition"
                      >
                        {tp.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex gap-2">
                    <input 
                      type="text" 
                      value={customTweak}
                      onChange={(e) => setCustomTweak(e.target.value)}
                      placeholder="या लिखें कि आपको क्या बदलाव चाहिए... (उदा: 'इसे और Emotional बनाओ')"
                      className="w-full bg-slate-950 text-slate-200 placeholder-slate-500 text-xs rounded-xl px-3.5 py-2.5 border border-slate-700 focus:outline-none focus:border-amber-500"
                    />
                    <button 
                      onClick={() => handleGenerate(customTweak || 'Rewrite in a fresh variation')}
                      disabled={loading}
                      className="px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-xl transition flex items-center gap-1.5 whitespace-nowrap shadow-md cursor-pointer disabled:opacity-50"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      <span>Re-generate</span>
                    </button>
                  </div>
                </div>
              )}

            </div>

            {/* Google NotebookLM Direct Copy & Link Dropdown */}
            <div className="bg-slate-900/70 backdrop-blur-md border border-indigo-500/30 rounded-2xl shadow-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setIsNotebookOpen(!isNotebookOpen)}
                className="w-full p-5 sm:p-6 flex items-center justify-between gap-3 text-left hover:bg-slate-800/40 transition cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400 shrink-0">
                    <Link2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-slate-100 flex items-center gap-2 flex-wrap">
                      <span>Google NotebookLM वीडियो कंटेनर</span>
                      {result && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-semibold">
                          Ready to Copy
                        </span>
                      )}
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      लिंक खोलने और डायरेक्ट स्क्रिप्ट कॉपी करने के लिए क्लिक करें
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`w-5 h-5 text-indigo-400 shrink-0 transition-transform duration-200 ${
                    isNotebookOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isNotebookOpen && (
                <div className="px-5 sm:px-6 pb-5 sm:pb-6 pt-4 border-t border-slate-800 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-slate-400">
                      यहां से तैयार स्क्रिप्ट कॉपी करें और सीधे अपने NotebookLM में पेस्ट करके वीडियो/ऑडियो बनाएं।
                    </p>
                    <a
                      href={notebookUrl}
                      target="_blank"
                      rel="external noopener noreferrer"
                      className="px-3.5 py-2 bg-gradient-to-r from-indigo-600 to-purple-600 hover:opacity-95 text-white text-xs font-bold rounded-xl transition flex items-center gap-1.5 shadow-md whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>NotebookLM खोलें</span>
                    </a>
                  </div>

                  {/* Linked Notebook URL Bar */}
                  <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[11px] font-semibold text-indigo-300 uppercase tracking-wider">
                        जुड़ा हुआ NotebookLM लिंक
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => copyToClipboard(notebookUrl, 'NotebookLM लिंक')}
                          className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] rounded-lg border border-slate-700 transition flex items-center gap-1"
                        >
                          <Copy className="w-3 h-3" /> Link Copy
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (isEditingNotebookUrl) {
                              let trimmed = notebookUrl.trim() || DEFAULT_NOTEBOOKLM_URL;
                              if (trimmed.startsWith('https://notebook.google.com/')) {
                                trimmed = trimmed.replace('https://notebook.google.com/', 'https://notebooklm.google.com/');
                              }
                              if (!trimmed.startsWith('https://')) {
                                showToast('कृपया https:// से शुरू होने वाला मान्य लिंक डालें', 'error');
                                return;
                              }
                              setNotebookUrl(trimmed);
                              localStorage.setItem('crazy_dots_notebooklm_url', trimmed);
                              if (currentUser) {
                                await saveUserPreferencesToCloud(currentUser.uid, { notebookUrl: trimmed });
                                showToast('NotebookLM लिंक Firebase Cloud में सेव हो गया!', 'success');
                              } else {
                                showToast('NotebookLM लिंक सेव हो गया!', 'success');
                              }
                            }
                            setIsEditingNotebookUrl(!isEditingNotebookUrl);
                          }}
                          className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-indigo-300 text-[11px] rounded-lg border border-slate-700 transition flex items-center gap-1"
                        >
                          <Edit3 className="w-3 h-3" /> {isEditingNotebookUrl ? 'Save' : 'Edit'}
                        </button>
                      </div>
                    </div>

                    {isEditingNotebookUrl ? (
                      <input
                        type="url"
                        value={notebookUrl}
                        onChange={(e) => setNotebookUrl(e.target.value)}
                        placeholder="https://notebooklm.google.com/notebook/..."
                        className="w-full bg-slate-900 text-slate-200 text-xs rounded-lg px-3 py-2 border border-indigo-500/50 focus:outline-none focus:border-indigo-400"
                      />
                    ) : (
                      <a
                        href={notebookUrl}
                        target="_blank"
                        rel="external noopener noreferrer"
                        className="block text-xs text-indigo-400 hover:text-indigo-300 underline truncate"
                      >
                        {notebookUrl}
                      </a>
                    )}
                  </div>

                  {/* Ready-to-Paste Container */}
                  <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-indigo-400 uppercase tracking-wider">
                        Direct Copy & Paste Box (NotebookLM के लिए तैयार)
                      </span>
                      <button
                        type="button"
                        disabled={!notebookPromptText.trim()}
                        onClick={() => copyToClipboard(notebookPromptText, 'NotebookLM कंटैंट')}
                        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-bold rounded-lg transition flex items-center gap-1.5 shadow"
                      >
                        <Copy className="w-3.5 h-3.5" /> डायरेक्ट कॉपी करें
                      </button>
                    </div>

                    <textarea
                      rows={6}
                      value={notebookPromptText}
                      onChange={(e) => setNotebookPromptText(e.target.value)}
                      placeholder="पहले ऊपर से AI Content जनरेट करें — इसके बाद NotebookLM में पेस्ट करने के लिए पूरा स्क्रिप्ट और विज़ुअल पैक अपने आप यहाँ तैयार मिलेगा..."
                      className="w-full bg-slate-900/90 text-slate-100 placeholder-slate-500 text-xs rounded-lg p-3 border border-slate-800 focus:outline-none focus:border-indigo-500 resize-y leading-relaxed"
                    />
                  </div>
                </div>
              )}
            </div>

          </div>

        </div>
      </main>

      {/* History Modal */}
      {showHistoryModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl max-h-[80vh] flex flex-col shadow-2xl">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
                <History className="w-5 h-5 text-amber-400" />
                <span>Generated Content History (Firestore Sync)</span>
              </h3>
              <button 
                onClick={() => setShowHistoryModal(false)}
                className="text-slate-400 hover:text-slate-100 p-1.5 rounded-lg bg-slate-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-4 flex-grow custom-scrollbar">
              {history.length === 0 ? (
                <div className="text-center py-12 text-slate-500 text-sm">कोई पुरानी हिस्ट्री नहीं है।</div>
              ) : (
                history.map((item) => (
                  <div key={item.id} className="bg-slate-950/80 border border-slate-800/80 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between text-xs text-slate-400 border-b border-slate-800 pb-2">
                      <span className="font-semibold text-amber-400">{item.platform} • 9:16 • {item.language || 'Hindi'} • {item.tone}</span>
                      <span>{item.timestamp}</span>
                    </div>
                    <p className="text-sm font-medium text-slate-200 line-clamp-2">Topic/Prompt: {item.prompt}</p>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button 
                        onClick={() => {
                          setResult(item.content);
                          setPartsList(Array.isArray(item.content.parts) ? item.content.parts : []);
                          setTotalDurationLabel(item.content.totalDurationLabel || '');
                          setVisualStyleLock(item.content.visualStyleLock || '');
                          setScriptText(item.content.script);
                          setCaptionText(item.content.caption);
                          setHashtagsText(item.content.hashtags);
                          setThumbnailText(item.content.thumbnailIdea || '');
                          setShowHistoryModal(false);
                          showToast('हिस्ट्री से कंटैंट लोड कर लिया गया है!', 'success');
                        }}
                        className="px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 rounded-lg text-xs font-semibold transition"
                      >
                        लोड करें (Load)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteHistoryItem(item.id)}
                        className="px-2.5 py-1.5 bg-red-500/15 hover:bg-red-500/25 text-red-400 border border-red-500/30 rounded-lg text-xs font-semibold transition flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> हटाएं
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="border-t border-slate-800 bg-slate-900/90 py-6 mt-12 text-center text-xs text-slate-400">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div>
            <span className="font-semibold text-slate-300">crazy dot's - Content Studio</span> &copy; 2026. All rights reserved.
          </div>
          <div className="font-medium text-slate-300 bg-slate-800 px-3 py-1.5 rounded-full border border-slate-700">
            Created by <span className="bg-gradient-to-r from-amber-400 via-pink-400 to-purple-400 bg-clip-text text-transparent font-bold">Pankaj Lohar</span> | X Digital Solution
          </div>
        </div>
      </footer>

    </div>
  );
}
