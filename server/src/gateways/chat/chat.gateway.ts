import { Logger } from "@nestjs/common";
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from "@nestjs/websockets";
import User from "middleware/database/schemas/user";
import { Server, Socket } from "socket.io";
import { Chat, Message } from "types";
import { Ack } from "@nestjs/websockets";

interface MessagePayload {
  room: string;
  toUser: string;
  message: Message;
  newChat: boolean;
  key: string;
  newChatObj?: any;
  image?: string;
}

@WebSocketGateway()
export class ChatGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server: Server;
  private logger = new Logger("ChatGateway");

  private connectedUsers = new Map<string, string>(); 
  private bufferMessages: MessagePayload[] = [];

  afterInit() {
    this.logger.log("✅ WebSocket Gateway initialized");
  }

  private getUserSocket(userId: string): string | undefined {
    return this.connectedUsers.get(userId);
  }

  private emitToUser(userId: string, event: string, data: any) {
    const socketId = this.getUserSocket(userId);
    if (socketId) this.server.to(socketId).emit(event, data);
  }
  
@SubscribeMessage("publishKeys")
async publishKeys(client: Socket, payload: { bundle: any }) {
  const userId = client.handshake.auth?.token;
  const b = payload?.bundle;
  if (!userId || !b?.ik || !b?.sik || !b?.spk || !Array.isArray(b?.opks)) {
    return { ok: false }; 
  }
  await User.updateOne(
    { id: userId },
    { $set: { keys: { ik: b.ik, sik: b.sik, spk: b.spk, opks: b.opks } } }
  );
  return { ok: true }; 
}

@SubscribeMessage("fetchBundle")
async fetchBundle(client: Socket, payload: { userId: string }) {
  const doc: any = await User.findOneAndUpdate(
    { id: payload.userId },
    [
      {
        $set: {
          keys: {
            $ifNull: ["$keys", { ik: null, sik: null, spk: null, opks: [] }]
          }
        }
      }
    ],
    { new: true }
  ).select("+keys");

  const k = doc?.keys;

  if (!k?.ik || !k?.spk) {
    return { ik: null, sik: null, spk: null, opk: null, ok: false };
  }

  const opk = k.opks?.[0] ?? null;
  if (opk) {
    await User.updateOne(
      { id: payload.userId },
      { $pop: { "keys.opks": -1 } }
    );
  }

  return { ik: k.ik, sik: k.sik, spk: k.spk, opk, ok: true };
}

  @SubscribeMessage("joinRoom")
  joinRoom(client: Socket, payload: { room: string; userId: string; otherUser: string }) {
    client.join(payload.room);
    const otherSocket = this.getUserSocket(payload.otherUser);
    if (otherSocket) {
      this.server.to(otherSocket).emit("readMessage", {
        chat: payload.room,
        readUser: payload.userId,
      });
    }
  }

  @SubscribeMessage("sendMessage")
  async handleMessage(client: Socket, payload: MessagePayload): Promise<void> {
    const { toUser, room, message, newChat, key } = payload;
    const receiverSocket = this.getUserSocket(toUser);

    if (newChat) {
      const userProps = await User.findOne({ id: message.authorId });
      if(!userProps) return;

      const newChatObj = {
        id: room,
        user: { id: userProps.id, profile: userProps.profile },
        messages: [message]
      };

      if (receiverSocket) {
        this.server.to(receiverSocket).emit("newChat", { newChat: newChatObj });
      } else {
        payload.newChatObj = newChatObj;
        this.bufferMessages.push({ ...payload });
      }
    } else {
      if (receiverSocket) {
        this.server.to(receiverSocket).emit("receiveMessage", message);
      } else {
        this.bufferMessages.push({ ...payload });
      }
    }
  }

  @SubscribeMessage("newChat")
  newChat(client: Socket, payload: { chat: any }) {
    this.server.emit("roomCreated", payload.chat);
  }

  @SubscribeMessage("verifyIfUserIsOnline")
  verifyIfUserIsOnline(client: Socket, payload: { userId: string }) {
    const isOnline = this.connectedUsers.has(payload.userId);
    client.emit("receiveIfUserIsOnline", isOnline);
  }

  @SubscribeMessage("userTyping")
  userTyping(client: Socket, payload: any) {
    this.server.to(payload.room).emit("userTyping", payload);
  }

  @SubscribeMessage("readMessage")
  readMessage(client: Socket, payload: { chat: string; reader: string, messageAuthor: string}) {
    if (!payload.reader || !payload.chat) return;

    this.emitToUser(payload.messageAuthor, "readMessage", {
      chat: payload.chat,
      messageAuthor: payload.messageAuthor,
      reader: payload.reader
    });

  }

  handleConnection(client: Socket) {
    const userId = client.handshake.auth?.token;
    if (!userId) {
      client.disconnect();
      return;
    }

    this.connectedUsers.set(userId, client.id);

    const pending = this.bufferMessages.filter((m) => m.toUser === userId);
    if (pending.length > 0) {
      for (const payload of pending) {
        if (payload.newChat) {
          this.server.to(client.id).emit("newChat", { newChat: payload.newChatObj });
        } else {
          this.server.to(client.id).emit("receiveMessage", payload.message);
        }
      }
      this.bufferMessages = this.bufferMessages.filter((m) => m.toUser !== userId);
    }
  }

  handleDisconnect(client: Socket) {
    for (const [userId, socketId] of this.connectedUsers.entries()) {
      if (socketId === client.id) {
        this.connectedUsers.delete(userId);
        break;
      }
    }
  }
}
