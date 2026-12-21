import { openResidentContact } from '../../lib/developerTestMode';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Phone,
  Send,
  CheckCheck,
  ShieldCheck,
  MessageCircle
} from 'lucide-react';
import { useNav } from '../../context/NavigationContext';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { auth, db, isFirebaseConfigured } from '../../lib/firebase';
import { collection, limit, onSnapshot, query, where } from '../../lib/firestore';
import { ChatMessage } from '../../types';

export const ChatView: React.FC = () => {
  const { goBack, activeParams } = useNav();
  const { chatMessages, sendChatMessage } = useApp();
  const { user } = useAuth();

  const recipientId = activeParams?.recipientId || 'provider-default';
  const recipientName = activeParams?.recipientName || 'Service Provider';
  const profession = activeParams?.profession || 'Specialist';
  const recipientPhone = (activeParams?.phone || '').trim();
  const recipientUserId = (activeParams?.recipientUserId || '').trim();

  const [cloudMessages, setCloudMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');

  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!isFirebaseConfigured || !db || !uid || !recipientId) return;

    const chatId = `${uid}_${recipientId}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
    const messagesRef = collection(db, 'chats', chatId, 'messages');
    const q = query(messagesRef, where('senderUid', '==', uid), limit(50));

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const loaded: ChatMessage[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data() as any;
          const timeLabel = d.createdAt
            ? new Date(d.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
            : 'Just now';
          loaded.push({
            id: docSnap.id,
            senderId: d.senderUid || uid,
            senderUid: d.senderUid,
            senderName: d.senderName || 'Citizen',
            recipientId: d.recipientId,
            recipientUserId: d.recipientUserId,
            text: d.text || '',
            timestamp: timeLabel,
            createdAt: d.createdAt,
            isMe: d.senderUid === uid
          });
        });
        loaded.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
        setCloudMessages(loaded);
      },
      (error) => {
        console.warn('[ChatView] Firestore listener error:', error);
      }
    );

    return () => unsubscribe();
  }, [recipientId]);

  const threadMessages = useMemo(() => {
    const localList = chatMessages[recipientId] || [];
    const byId = new Map<string, ChatMessage>();
    cloudMessages.forEach((m) => byId.set(m.id, m));
    localList.forEach((m) => {
      if (!byId.has(m.id)) byId.set(m.id, m);
    });
    const combined = Array.from(byId.values()).sort((a, b) =>
      (a.createdAt || '').localeCompare(b.createdAt || '')
    );

    if (combined.length === 0) {
      return [
        {
          id: 'init-1',
          senderId: recipientId,
          senderName: recipientName,
          text: `Namaskar! Send a message to ${recipientName.split(' ')[0]} or use Call / SMS above for immediate assistance in Jalpaiguri.`,
          timestamp: 'Ready',
          isMe: false
        }
      ];
    }
    return combined;
  }, [chatMessages, cloudMessages, recipientId, recipientName]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    const textToSend = inputText.trim();
    setInputText('');
    await sendChatMessage(recipientId, textToSend, user?.name || 'Citizen', recipientUserId);
  };

  const cleanPhone = recipientPhone.replace(/\s+/g, '');

  return (
    <div className="w-full min-h-screen bg-[#FAF8F5] dark:bg-[#0B1224] flex flex-col justify-between select-none transition-colors">
      {/* Header */}
      <header className="w-full sticky top-0 z-30 bg-[#FAF8F5]/95 dark:bg-[#0B1224]/95 backdrop-blur-md border-b border-[#E8E4DA] dark:border-white/10">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={goBack}
              className="w-9 h-9 rounded-full bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 flex items-center justify-center text-[#0F172A] dark:text-white shadow-sm hover:bg-[#F3F0E6] dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-white leading-tight flex items-center gap-1 truncate">
                <span className="truncate">{recipientName}</span>
                <ShieldCheck className="w-3.5 h-3.5 text-[#007AFF] shrink-0" />
              </h2>
              <span className="text-[11px] font-semibold text-[#007AFF] dark:text-[#38BDF8] block truncate">
                {profession} • Direct Contact
              </span>
            </div>
          </div>

          {cleanPhone && (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => openResidentContact(`sms:${cleanPhone}`)}
                className="px-2.5 h-9 rounded-full bg-sky-50 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-300 border border-sky-200 dark:border-sky-800/40 flex items-center justify-center gap-1 text-xs font-bold shadow-xs cursor-pointer"
                title="Send SMS"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>SMS</span>
              </button>
              <button
                type="button"
                onClick={() => openResidentContact(`tel:${cleanPhone}`)}
                className="px-2.5 h-9 rounded-full bg-blue-50 dark:bg-blue-950/60 text-[#007AFF] dark:text-blue-300 border border-blue-200 dark:border-blue-800/40 flex items-center justify-center gap-1 text-xs font-bold shadow-xs cursor-pointer"
                title="Call Worker"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Call</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Messages Scroll Area */}
      <div className="flex-1 w-full max-w-3xl mx-auto p-4 space-y-3 overflow-y-auto">
        <div className="text-center my-2">
          <span className="text-[10px] font-bold bg-[#EFECE6] dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-3 py-1 rounded-full">
            Realtime Direct Connection
          </span>
        </div>

        {threadMessages.map((m) => (
          <div
            key={m.id}
            className={`flex ${m.isMe ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-xs font-semibold space-y-1 shadow-xs ${
                m.isMe
                  ? 'bg-[#007AFF] text-white rounded-br-none'
                  : 'bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-white border border-[#E8E4DA] dark:border-white/10 rounded-bl-none'
              }`}
            >
              <p className="leading-relaxed">{m.text}</p>
              <div
                className={`text-[9px] flex items-center justify-end gap-1 ${
                  m.isMe ? 'text-blue-100' : 'text-slate-400'
                }`}
              >
                <span>{m.timestamp}</span>
                {m.isMe && <CheckCheck className="w-3 h-3 text-blue-100" />}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Input bar */}
      <div className="w-full bg-white dark:bg-[#0F172A] border-t border-[#E8E4DA] dark:border-white/10">
        <form onSubmit={handleSend} className="max-w-3xl mx-auto p-3 flex items-center gap-2">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={`Text ${recipientName.split(' ')[0]}...`}
            className="flex-1 bg-[#FAF8F5] dark:bg-[#0B1224] border border-[#D2CEBE] dark:border-white/10 rounded-full px-4 py-2.5 text-xs font-semibold text-[#0F172A] dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#007AFF]"
          />
          <button
            type="submit"
            className="w-10 h-10 rounded-full bg-[#007AFF] text-white flex items-center justify-center shadow-md active:scale-95 transition-all cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4 fill-white" />
          </button>
        </form>
      </div>
    </div>
  );
};

