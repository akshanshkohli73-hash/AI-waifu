export interface Message {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
  mood?: Mood;
  audioUrl?: string;
}

export type Mood = 'happy' | 'flustered' | 'concerned' | 'thinking' | 'angry';

export interface SubTask {
  id: string;
  title: string;
  completed: boolean;
}

export interface Task {
  id: string;
  title: string;
  priority: 'high' | 'medium' | 'low';
  completed: boolean;
  createdAt: string;
  subtasks?: SubTask[];
  peptalk?: string;
  isSplitting?: boolean;
}

export interface Note {
  id: string;
  title: string;
  content: string;
  updatedAt: string;
}

export interface InstagramMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: string;
  isIncoming: boolean;
  repliedBy?: 'user' | 'riko';
}

export interface InstagramThread {
  id: string;
  participantName: string;
  participantUsername: string;
  avatarUrl?: string;
  lastMessageText: string;
  lastMessageTime: string;
  unread: boolean;
  messages: InstagramMessage[];
  autoPilotEnabled: boolean;
  isSpamOrRival?: boolean;
}

export interface Reminder {
  id: string;
  text: string;
  dateTime: string;
  completed: boolean;
}

export interface Stats {
  affection: number;
  messagesSent: number;
  giftsGiven: number;
  level: number;
  exp: number;
}
