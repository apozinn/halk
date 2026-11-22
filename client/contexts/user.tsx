import { createContext, useEffect, useState, ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { User, UserContextSchema } from "@/types";
import RegisterForPushNotificationsAsync from "@/notifications/notificationsInitializer";

export const UserContext = createContext<UserContextSchema>({} as UserContextSchema);

export const UserProvider = ({ children }: { children: ReactNode }) => {
  const [userState, setUserState] = useState<Omit<UserContextSchema, "updateUser">>({
    logged: false,
    fixedMessages: [],
    user: null,
  });
  
  const [loaded, setLoaded] = useState(false);

  const updateUser = async (newData: { user?: Partial<User>, logged?: boolean}) => {
    setUserState((prev) => {
      let newObject = {
        logged: newData?.logged ?? prev?.logged,
        fixedMessages: newData?.fixedMessages ?? prev?.fixedMessages,
        user: newData?.user as User ?? prev?.user as User
      };
      AsyncStorage.setItem("user", JSON.stringify(newObject)).catch(console.error);
      return newObject;
    });
  };

  useEffect(() => {
    (async () => {
      try {
        const stored = await AsyncStorage.getItem("user");
        if (stored) {
          const parsed = JSON.parse(stored);
          setUserState(parsed);
        }
      } catch (err) {
        console.error("error in user context:", err);
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  useEffect(() => {
  if (userState?.user?.id?.length) {
    (async () => {
      const token = await RegisterForPushNotificationsAsync();
    })();
  }
}, [userState?.user?.id]);

  if (!loaded) return null;

  return (
    <UserContext.Provider
      value={{
        ...userState,
        updateUser,
      }}
    >
      {children}
    </UserContext.Provider>
  );
};
