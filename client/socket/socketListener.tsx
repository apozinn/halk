import { useContext, useEffect, useRef } from "react";
import { SocketController } from "./socketController";
import { UserContext } from "@/contexts/user";
import { ChatsContext } from "@/contexts/chats";
import { Chat, Message } from "@/types";
import { saveChatImage } from "@/utils/saveChatImage";
import { saveChatVideo } from "@/utils/saveChatVideo";
import SendNotification from "@/notifications/sendNotification";
import { usePathname } from "expo-router";
import { searchUser } from "@/middleware/api";
import { decryptMessage, ensureKeys, getPublicBundle } from "@/lib/signal";
import * as SecureStore from "expo-secure-store";

async function prepareIncoming(chatId: string, peerId: string, m: Message): Promise<Message | null> {
  try {
    const msg = await decryptMessage(peerId, m);
    if (msg.image) {
      const p = await saveChatImage(chatId, msg.image);
      if (p) msg.image = p;
    }
    if (msg.video) {
      const p = await saveChatVideo(chatId, msg.video);
      if (p) msg.video = p;
    }
    return msg;
  } catch (error) {
    console.error("Failed to process/decrypt message:", error);
    return null;
  }
}

export default function SocketListener() {
  const { user, updateUser } = useContext(UserContext);
  const { chats, updateChats } = useContext(ChatsContext);
  const path = usePathname();

  const chatsRef = useRef(chats);
  const pathRef = useRef(path);
  const userRef = useRef(user);

  chatsRef.current = chats;
  pathRef.current = path;
  userRef.current = user;

  useEffect(() => {
    if (!user?.id) return;

    const socketController = SocketController.getInstance({
      url: process.env.EXPO_PUBLIC_API_URL,
      token: user.id,
    });

    socketController.injectAccessors({ 
      getUser: () => userRef.current, 
      updateUser, 
      getChats: () => chatsRef.current, 
      updateChats 
    });

    if (!socketController.isConnected()) socketController.connect();

    const setupKeysAndPublish = async () => {
      try {
        await ensureKeys(async (bundle) => {
          const r = await socketController.emitWithAck("publishKeys", { bundle });
          if (!r?.ok) throw new Error("publishKeys failed");
        });
      } catch (e) {
        console.warn("ensureKeys failed, retrying...", e);
        await SecureStore.deleteItemAsync("halk_signal_identity");
      }
    };

    setupKeysAndPublish();

    const handleConnect = async () => {
      await setupKeysAndPublish();
      try {
        const bundle = await getPublicBundle();
        if (bundle) {
          const r = await socketController.emitWithAck("publishKeys", { bundle });
        }
      } catch (e) {
        console.warn("republish failed", e);
      }
    };

    const handleReceiveMessage = async (message: Message) => {
      const updatedChats = [...chatsRef.current];
      let chatIndex = updatedChats.findIndex((c) => c.id === message.chatId);
      
      if (chatIndex === -1) {
        let authorObj = await searchUser(message.authorId);
        if (authorObj.length > 0) authorObj = authorObj[0];
        if (!authorObj || !authorObj.id) return;

        const newChatObj: Chat = {
          id: message.chatId,
          user: { id: authorObj.id, profile: authorObj.profile },
          messages: [],
        };
        updatedChats.push(newChatObj);
        chatIndex = updatedChats.length - 1;
      }

      if (updatedChats[chatIndex].messages.some((m) => m.id === message.id)) return;

      const newMessage = await prepareIncoming(updatedChats[chatIndex].id, message.authorId, message);
      if (!newMessage) return;

      updatedChats[chatIndex] = { 
        ...updatedChats[chatIndex], 
        messages: [...updatedChats[chatIndex].messages, newMessage] 
      };
      
      updateChats(updatedChats);

      if (pathRef.current !== `/chat/chat?chatId=${message.chatId}`) {
        SendNotification({ message: newMessage, author: updatedChats[chatIndex].user });
      }
    };

    const handleNewChat = async ({ newChat }: { newChat: Chat }) => {
      const updatedChats = [...chatsRef.current];
      const existingIndex = updatedChats.findIndex((c) => c.id === newChat.id);
      const existing = existingIndex !== -1 ? updatedChats[existingIndex] : null;
      
      const incoming: Message[] = [];
      for (const m of newChat.messages) {
        if (existing?.messages.some((x) => x.id === m.id)) continue;
        const prepared = await prepareIncoming(newChat.id, newChat.user.id, m);
        if (prepared) incoming.push(prepared);
      }
      
      if (incoming.length === 0) return;

      if (existingIndex !== -1) {
        updatedChats[existingIndex] = { 
          ...updatedChats[existingIndex], 
          messages: [...updatedChats[existingIndex].messages, ...incoming] 
        };
      } else {
        updatedChats.push({ ...newChat, messages: incoming });
      }
      
      updateChats(updatedChats);
      SendNotification({ message: incoming[0], author: newChat.user });
    };

    const handleReadMessage = ({ chat: chatId }: { chat: string }) => {
      const updatedChats = chatsRef.current.map((c) => {
        if (c.id === chatId) {
          return {
            ...c,
            messages: c.messages.map((m) => 
              (m.authorId === userRef.current?.id && !m.read) ? { ...m, read: true } : m
            )
          };
        }
        return c;
      });
      updateChats(updatedChats);
    };

    socketController.on("connect", handleConnect);
    socketController.on("receiveMessage", handleReceiveMessage);
    socketController.on("newChat", handleNewChat);
    socketController.on("readMessage", handleReadMessage);

    return () => {
      if (socketController.off) {
        socketController.off("connect", handleConnect);
        socketController.off("receiveMessage", handleReceiveMessage);
        socketController.off("newChat", handleNewChat);
        socketController.off("readMessage", handleReadMessage);
      }
      socketController.disconnect();
    };
  }, [user?.id]);

  return null;
}