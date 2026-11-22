import React, { useCallback, useEffect, useMemo, useContext } from "react";
import {
  View,
  StyleSheet,
  FlatList,
  ListRenderItem,
  TouchableOpacity,
} from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { UserContext } from "@/contexts/user";
import { getColors } from "@/constants/Colors";
import { Text } from "@/components/themed/Themed";

export default function FixedMessagesPage() {
  const { updateUser, user, fixedMessages } = useContext(UserContext);
  const colors = getColors();
  const navigation = useRouter();
  const { t } = useTranslation();

  useEffect(() => {
    if (!fixedMessages) {
      updateUser({ fixedMessages: [] });
    }
  }, [fixedMessages, updateUser]);

  const k_data = useMemo(() => {
    return [...(fixedMessages ?? [])].reverse();
  }, [fixedMessages]);

  const goToMessage = useCallback(
    (item: any) => {
      navigation.navigate({
        pathname: "chat/chat",
        params: {
          id: item?.chatId,
          goToMessage: item?.id,
        },
      });
    },
    [navigation]
  );

  const renderItem: ListRenderItem<any> = useCallback(
    ({ item }) => (
      <TouchableOpacity
        style={[styles.messageContainer, { backgroundColor: colors.mainColor }]}
        onPress={() => goToMessage(item)}
      >
        <Text>{item?.content}</Text>
      </TouchableOpacity>
    ),
    [colors.mainColor, goToMessage]
  );

  const keyExtractor = useCallback((item: any) => item.id, []);

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={k_data}
        renderItem={renderItem}
        keyExtractor={keyExtractor}
        contentContainerStyle={styles.mainContainer}
        removeClippedSubviews={true}
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={5}
        keyboardShouldPersistTaps="handled"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  mainContainer: {
    flex: 1,
  },
  messageContainer: {
    margin: 5,
    padding: 5,
    borderRadius: 10,
  },
});