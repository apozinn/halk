export interface User = {
    id: string;
    phone: string;
    profile: {
        name: string;
        username: string;
        avatar: string;
        bio: string;
    };
};

export interface UserContextSchema {
  logged: boolean;
  user: User | null;
  fixedMessages: [];
  updateUser: (newData: { user?: Partial<User>, logged?: boolean}) => Promise<void>;
}

export interface Message = {
    id: string;
    content: string;
    authorId: String;
    createdAt: number;
    read: boolean;
    chatId: string;
    image?: string;
    video?: string;
};

export interface Chat = {
    id: string;
    messages: Message[];
    user: User;
    newChat: boolean;
};

export interface ReadMessageCallBack = {
    chat: string;
    reader: string;
    messageAuthor: string;
}