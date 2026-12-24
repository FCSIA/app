import { useEffect, useRef, useState } from "react";
import { Image, Keyboard, KeyboardAvoidingView, Platform, ScrollView, View, useWindowDimensions, type KeyboardEvent, type TextInput } from "react-native";
import { Redirect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { pickNavigationLoadingFact } from "@ia/fun-facts";
import { Button, LoadingFact, PasswordField, TextField, Txt } from "@/components/ui";
import { FieldProblem } from "@/features/clubs/club-management-controls";
import { LoginVisual } from "@/features/login/login-visual";
import { authClient } from "@/lib/auth-client";
import { useConvexAuth } from "@/lib/convex-react";
import { useTheme } from "@/lib/theme";
import { radii, spacing } from "@/lib/tokens";
import { iaOrbitForTheme } from "@/components/ui/ia-orbit";
import { readSchoolId } from "~/apps/shared/forgiving-input";

const SESSION_PICKUP_TIMEOUT_MS = 10_000;
const MAX_SESSION_REFETCHES = 3;
/** How far the form sits over the faded end of the photo. */
const FORM_OVERLAP = 72;

export default function LoginScreen() {
  const { color, name } = useTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const [typing, setTyping] = useState(false);
  // Room for the school up top while the whole form still fits below it. The
  // photo gives way to the keyboard so the Sign in button stays in reach.
  const visualHeight = typing ? insets.top + FORM_OVERLAP + spacing.sm : Math.max(240, windowHeight * 0.48);

  useEffect(() => {
    const ios = Platform.OS === "ios";
    const follow = (open: boolean) => (event: KeyboardEvent) => {
      if (ios) Keyboard.scheduleLayoutAnimation(event);
      setTyping(open);
    };
    const subscriptions = [
      Keyboard.addListener(ios ? "keyboardWillShow" : "keyboardDidShow", follow(true)),
      Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", follow(false)),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, []);
  const [uniqueId, setUniqueId] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [loadingFact, setLoadingFact] = useState(pickNavigationLoadingFact);
  // The school ID whose sign-in the server accepted, and a counter that
  // restarts the wait each time this screen asks Convex to pick it up.
  const [signedInAs, setSignedInAs] = useState<string | null>(null);
  const [pickupAttempt, setPickupAttempt] = useState(0);
  const auth = useConvexAuth();
  const session = authClient.useSession();
  const sessionRetriesRef = useRef(0);
  const passwordRef = useRef<TextInput>(null);
  const canSubmit = !!uniqueId.trim() && !!password;

  // After a sign-out in the same app run, the refetch Better Auth fires on
  // sign-in often never updates `useSession()`, so Convex never receives a
  // token. Asking the session store directly picks the new cookie up. The
  // store's `refetch` is stable across renders.
  const refetchSession = session.refetch;

  useEffect(() => {
    if (!pickupAttempt || auth.isAuthenticated) return;
    const timeout = setTimeout(() => {
      setLoading(false);
      setProblem("Your account didn’t finish loading. Try again.");
    }, SESSION_PICKUP_TIMEOUT_MS);
    return () => clearTimeout(timeout);
  }, [auth.isAuthenticated, pickupAttempt]);

  // If a refetch still settles without a session, ask again a few times
  // before the timeout above gives up.
  const sessionSettledEmpty =
    !!signedInAs && !session.isPending && !session.isRefetching && !session.data;
  useEffect(() => {
    if (!sessionSettledEmpty) return;
    if (sessionRetriesRef.current >= MAX_SESSION_REFETCHES) return;
    sessionRetriesRef.current += 1;
    void refetchSession();
  }, [refetchSession, sessionSettledEmpty]);

  function awaitSessionPickup() {
    sessionRetriesRef.current = 0;
    void refetchSession();
    // Stay in the loading state until the redirect below takes over.
    setPickupAttempt((attempt) => attempt + 1);
  }

  async function signIn() {
    if (!canSubmit || loading) return;
    const username = readSchoolId(uniqueId);
    setProblem(null);
    setLoadingFact(pickNavigationLoadingFact());
    setLoading(true);
    // The server already accepted this account and only the pickup timed out:
    // wait for that session again instead of creating a second one.
    if (signedInAs === username) {
      awaitSessionPickup();
      return;
    }
    try {
      const result = await authClient.signIn.username({
        username,
        password,
      } as any);
      if (result.error) {
        setLoading(false);
        setProblem(
          result.error.code === "INVALID_USERNAME_OR_PASSWORD"
            ? "That School ID or password isn’t right."
            : (result.error.message ?? "Check your School ID and password."),
        );
        return;
      }
      setSignedInAs(username);
      awaitSessionPickup();
    } catch {
      setLoading(false);
      setProblem("Can’t reach IA App. Check your connection and try again.");
    }
  }

  // Leave only once Convex has picked up the new session. Replacing to the
  // tabs earlier lets their auth guard see the stale signed-out state and
  // bounce back here mid-transition, which crashes Fabric on Android. This
  // still redirects if the session arrives after the pickup timeout.
  if (signedInAs && auth.isAuthenticated) return <Redirect href="/dashboard" />;

  return (
    <View style={{ flex: 1, backgroundColor: color("background") }}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView
          bounces={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + spacing.lg }}
        >
          <LoginVisual height={visualHeight} />
          <View
            style={{
              width: "100%",
              maxWidth: 440,
              alignSelf: "center",
              paddingHorizontal: spacing.xl,
              marginTop: -FORM_OVERLAP,
              gap: spacing.xl,
            }}
          >
            <View style={{ alignItems: "center", gap: spacing.md }}>
              <Image
                source={iaOrbitForTheme(name)}
                accessibilityLabel="IA Orbit"
                style={{ width: 68, height: 68, borderRadius: radii.lg }}
                resizeMode="contain"
              />
              <Txt variant="display" accessibilityRole="header">Innovation Academy</Txt>
            </View>

            <View style={{ gap: spacing.lg }}>
              <TextField
                accessibilityLabel="School ID"
                autoCapitalize="characters"
                autoComplete="username"
                autoCorrect={false}
                placeholder="School ID"
                value={uniqueId}
                onChangeText={(value) => {
                  setUniqueId(value);
                  setProblem(null);
                }}
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => passwordRef.current?.focus()}
                style={{ minHeight: 50 }}
              />
              <PasswordField
                ref={passwordRef}
                accessibilityLabel="Password"
                autoComplete="current-password"
                placeholder="Password"
                value={password}
                onChangeText={(value) => {
                  setPassword(value);
                  setProblem(null);
                }}
                returnKeyType="go"
                onSubmitEditing={() => void signIn()}
                style={{ minHeight: 50 }}
              />
              {problem ? <FieldProblem>{problem}</FieldProblem> : null}
              <Button title="Sign in" variant="inverse" size="lg" loading={loading} disabled={!canSubmit} onPress={() => void signIn()} />
              {loading ? <LoadingFact fact={loadingFact} /> : null}
            </View>
            <Txt variant="label" style={{ textAlign: "center", fontWeight: "400" }}>
              Can’t sign in? Ask a school administrator.
            </Txt>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
