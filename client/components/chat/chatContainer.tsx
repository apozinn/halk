import React, { useState, useContext, useMemo, useCallback, memo } from "react";
import { StyleSheet, TouchableOpacity, View } from "react-native";
import { Avatar } from "@kolking/react-native-avatar";
import { Ionicons } from "@expo/vector-icons";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useRouter } from "expo-router";
import { t } from "i18next";
import { UserContext } from "@/contexts/user";
import { Chat, Message } from "@/types";
import { getColors } from "@/constants/Colors";
import { Text } from "../themed/Themed";
import { ThemedText } from "../themed/ThemedText";
import formatMessageTime from "@/utils/fornatMessageTime";
import ChatModal from "../modals/chat";

const ChatContainer = ({ chat }: { chat: Chat }) => {
  const { user } = useContext(UserContext);
  const colors = getColors();
  const navigation = useRouter();

  const [visible, setVisible] = useState(false);

  const lastMessage = chat?.messages?.at(-1) as Message | undefined;

  const unreadMessagesCount = useMemo(() => {
    if (!chat.messages || chat.messages.length === 0) return 0;
    if (lastMessage?.authorId === user?.id) return 0;
    
    return chat.messages.filter(
      (m) => !m.read && m.authorId !== user?.id
    ).length;
  }, [chat.messages, lastMessage?.authorId, user?.id]);

  const handleNavigate = useCallback(() => {
    navigation.navigate({
      pathname: "chat/chat",
      params: { id: chat.id },
    });
  }, [navigation, chat.id]);

  const handleOpenModal = useCallback(() => {
    setVisible(true);
  }, []);

  if (!user) return null;

  return (
    <TouchableOpacity
      style={styles.chatContainer}
      onPress={handleNavigate}
      onLongPress={handleOpenModal}
    >
      {visible && (
        <ChatModal chat={chat} visible={visible} setVisible={setVisible} />
      )}

      <View style={styles.chatLeft}>
        <Avatar
          size={55}
          name={chat.user.profile.username || chat.user.profile.name}
          source={
            chat.user.profile.avatar
              ? { uri: chat.user.profile.avatar }
              : undefined
          }
          colorize
          radius={50}
        />

        <View style={{ justifyContent: "center" }}>
          <ThemedText style={styles.chatName}>
            {chat.user.profile.username}
          </ThemedText>

          {lastMessage && (
            <View style={styles.messageRow}>
              {lastMessage.image ? (
                <MaterialCommunityIcons
                  name="image"
                  size={20}
                  color={
                    lastMessage.authorId !== user.id
                      ? "gray"
                      : lastMessage.read
                      ? colors.tint
                      : "gray"
                  }
                  style={{ marginRight: 2 }}
                />
              ) : lastMessage.authorId === user.id ? (
                <Ionicons
                  name="checkmark-done"
                  size={20}
                  color={lastMessage.read ? colors.tint : "gray"}
                  style={{ marginRight: 2 }}
                />
              ) : null}

              {lastMessage.image ? (
                <ThemedText>{t("chat.isImageMessage")}</ThemedText>
              ) : (
                <Text style={styles.messageContent} numberOfLines={1}>
                  {lastMessage.content || ""}
                </Text>
              )}
            </View>
          )}
        </View>
      </View>

      <View style={styles.chatRight}>
        <Text style={styles.messageDate}>
          {lastMessage ? formatMessageTime(lastMessage.createdAt) : ""}
        </Text>
        {unreadMessagesCount > 0 && (
          <Text style={styles.unread}>{unreadMessagesCount}</Text>
        )}
      </View>
    </TouchableOpacity>
  );
};

export default memo(ChatContainer, (prevProps, nextProps) => {
  return (
    prevProps.chat.id === nextProps.chat.id &&
    prevProps.chat.messages.length === nextProps.chat.messages.length &&
    prevProps.chat.messages.at(-1)?.id === nextProps.chat.messages.at(-1)?.id &&
    prevProps.chat.messages.filter((m) => !m.read).length ===
      nextProps.chat.messages.filter((m) => !m.read).length
  );
});

const styles = StyleSheet.create({
  chatContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderRadius: 10,
    padding: 8,
  },
  chatLeft: { flexDirection: "row", gap: 10 },
  chatRight: { alignItems: "center" },
  chatName: { fontWeight: "bold", fontSize: 17, color: "#000" },
  messageRow: { flexDirection: "row", alignItems: "center" },
  messageContent: { fontSize: 13, opacity: 0.8 },
  messageDate: { fontSize: 11, marginBottom: 3 },
  unread: {
    backgroundColor: "#2f95dc",
    borderRadius: 50,
    textAlign: "center",
    color: "white",
    paddingHorizontal: 5,
    minWidth: 20,
  },
  modal: { justifyContent: "flex-end", margin: 0 },
  scrollableModal: { minHeight: 500 },
  modalContent: {
    height: 500,
    padding: 10,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
  },
  modalTopProfile: {
    flexDirection: "row",
    alignItems: "center",
    padding: 10,
    borderRadius: 50,
    gap: 10,
  },
  profileName: { fontWeight: "bold", fontSize: 15 },
  modalLinks: {},
  modalLink: { padding: 10, flexDirection: "row", alignItems: "center" },
  modalLinkText: { marginLeft: 10, fontSize: 17 },
  modalBarContainer: { justifyContent: "center", alignItems: "center" },
  modalBar: {
    backgroundColor: "#fff",
    width: 60,
    height: 6,
    borderRadius: 10,
    marginBottom: 5,
  },
});