import React, { useEffect, useState, useContext, useCallback, useRef } from "react";
import {
  StyleSheet,
  View,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  TouchableWithoutFeedback,
  Keyboard,
} from "react-native";
import { AntDesign } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { Avatar } from "@kolking/react-native-avatar";
import { useRouter, useLocalSearchParams } from "expo-router";
import { t } from "i18next";

import { UserContext } from "@/contexts/user";
import { ChatsContext } from "@/contexts/chats";
import { getColors } from "@/constants/Colors";
import { ThemedView } from "@/components/themed/ThemedView";
import { ThemedText } from "@/components/themed/ThemedText";
import MessagesContainer from "@/components/chat/messagesContainer";
import BottomContent from "@/components/chat/bottomContent";
import MessageModal from "@/components/modals/message";
import { Chat, Message } from "@/types";
import { SocketController } from "@/socket/socketController";

export default function ChatScreen() {
  const { user } = useContext(UserContext);
  const { chats, updateChats } = useContext(ChatsContext);

  const navigation = useRouter();
  const { id, goToMessage } = useLocalSearchParams();

  const [chat, setChat] = useState<Chat | undefined>(undefined);
  const [messageModal, setMessageModal] = useState<Message | undefined>(undefined);
  const [userIsOnline, setUserIsOnline] = useState(false);
  const [userIsTyping, setUserIsTyping] = useState(false);

  const colors = getColors();
  const hasMarkedAsRead = useRef(false);

  useEffect(() => {
    if (!id || !chats.length || !user) return;
    const foundChat = chats.find((c) => c.id === id);
    setChat(foundChat);
  }, [chats, id, user]);

  useEffect(() => {
    if (!user?.id || !chat?.id || !chat?.user?.id) return;

    const currentSocket = SocketController.getInstance({
      url: process.env.EXPO_PUBLIC_API_URL,
      token: user.id,
    });

    currentSocket.emit("verifyIfUserIsOnline", { userId: chat.user.id });
    
    if (!hasMarkedAsRead.current) {
      currentSocket.emit("readMessage", {
        chat: chat.id,
        reader: user.id,
        messageAuthor: chat.user.id,
      });
      hasMarkedAsRead.current = true;
    }

    const handleTyping = (data: any) => setUserIsTyping(data.typing);
    const handleOnline = (data: any) => setUserIsOnline(data.isOnline);

    currentSocket.on("userTyping", handleTyping);
    currentSocket.on("verifyIfUserIsOnline", handleOnline);

    return () => {
      currentSocket.off("userTyping", handleTyping);
      currentSocket.off("verifyIfUserIsOnline", handleOnline);
    };
  }, [chat?.id, chat?.user?.id, user?.id]);

  useEffect(() => {
    if (!chat || !user || !updateChats) return;

    const hasUnread = chat.messages.some(
      (m) => m.authorId !== user.id && !m.read
    );

    if (hasUnread) {
      const updatedChats = chats.map((c) => {
        if (c.id === chat.id) {
          return {
            ...c,
            messages: c.messages.map((m) =>
              m.authorId !== user.id && !m.read ? { ...m, read: true } : m
            ),
          };
        }
        return c;
      });
      updateChats(updatedChats);
    }
  }, [chat?.id, user?.id]);

  const handleGoBack = useCallback(() => {
    navigation.navigate("/");
  }, [navigation]);

  const handleOpenProfile = useCallback(() => {
    if (!chat) return;
    navigation.navigate({
      pathname: "/chat/profile",
      params: { chatId: chat.id },
    });
  }, [navigation, chat]);

  if (!chat || !user) return null;

  const avatarSource = chat.user?.profile?.avatar
    ? { uri: chat.user.profile.avatar }
    : undefined;

  const displayName = chat.user?.profile?.username || chat.user?.profile?.name || "Usuário";

  return (
    <>
      <MessageModal
        messageModal={messageModal}
        setMessageModal={setMessageModal}
      />

      <SafeAreaView
        style={[styles.safeArea, { backgroundColor: colors.defaultColors.card }]}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={{ flex: 1 }}
        >
          <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
            <ThemedView style={styles.container}>
              <View
                style={[
                  styles.topContainer,
                  { backgroundColor: colors.defaultColors.card },
                ]}
              >
                <View style={styles.topContainerLeft}>
                  <TouchableOpacity style={styles.button} onPress={handleGoBack}>
                    <AntDesign name="arrow-left" size={25} color={colors.tint} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={handleOpenProfile}
                    style={styles.userProfile}
                  >
                    <Avatar
                      size={45}
                      name={displayName}
                      source={avatarSource}
                      colorize
                      radius={50}
                    />

                    <View style={styles.userInfo}>
                      <ThemedText style={styles.username}>
                        {displayName}
                      </ThemedText>
                      <ThemedText style={styles.isOnline}>
                        {userIsTyping ? t("chat.typing") : userIsOnline ? "online" : ""}
                      </ThemedText>
                    </View>
                  </TouchableOpacity>
                </View>
              </View>

              <MessagesContainer
                user={user}
                chats={chats}
                updateChats={updateChats}
                chat={chat}
                colors={colors}
                setMessageModal={setMessageModal}
                goToMessage={goToMessage as string}
              />
              <BottomContent chat={chat} />
            </ThemedView>
          </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  topContainer: {
    flexDirection: "row",
    alignItems: "center",
    padding: 5,
    justifyContent: "space-between",
  },
  topContainerLeft: {
    flexDirection: "row",
    alignItems: "center",
  },
  topContainerRight: {
    flexDirection: "row",
    alignItems: "center",
  },
  userProfile: {
    flexDirection: "row",
    alignItems: "center",
  },
  userInfo: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 10,
  },
  username: {
    fontWeight: "bold",
    fontSize: 18,
  },
  isOnline: {
    fontSize: 13,
    marginLeft: 6,
  },
  button: {
    padding: 5,
  },
});