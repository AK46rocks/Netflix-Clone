import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import "./App.css";
import HomeScreen from "./pages/HomeScreen/HomeScreen";
import SignupScreen from "./pages/SignupScreen/SignupScreen";
import { auth } from "./firebase";
import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { login, logout, userSelector } from "./reducers/userSlice";
import ProfileScreen from "./pages/ProfileScreen/ProfileScreen";
import Loading from "./components/Loading/Loading";
import MovieScreen from "./pages/MovieScreen/MovieScreen";
import ScrollToTop from "./ScrollToTop";
import SearchScreen from "./pages/SearchScreen/SearchScreen";
import AskAIScreen from "./pages/AskAIScreen/AskAIScreen";
import GroupsScreen from "./pages/GroupsScreen/GroupsScreen";
import { addList } from "./actions";
import { migrateLocalWatchlist, subscribeWatchlist } from "./api/watchlist";

// old /chat links: invite/group deep links go to Groups, everything else to Ask AI
function LegacyChatRedirect() {
  const { search } = useLocation();
  const p = new URLSearchParams(search);
  if (p.get("group")) return <Navigate to={`/groups/${p.get("group")}`} replace />;
  if (p.get("join")) return <Navigate to={`/groups?join=${encodeURIComponent(p.get("join"))}`} replace />;
  return <Navigate to="/ask-ai" replace />;
}

function App() {
  const user = useSelector(userSelector);
  const [loading, setLoading] = useState(true);
  const dispatch = useDispatch();

  useEffect(() => {
    const unsubcribe = auth.onAuthStateChanged((userAuth) => {
      if (userAuth) {
        dispatch(
          login({
            uid: userAuth.uid,
            email: userAuth.email,
            displayName: userAuth?.displayName || "",
          })
        );
        setLoading(false);
      } else {
        setLoading(false);
        dispatch(logout());
      }
    });
    return unsubcribe;
  }, []);

  // The watchlist lives in Firestore (users/{uid}/watchlist) so it follows the account across devices.
  useEffect(() => {
    if (!user?.uid) {
      dispatch(addList([]));
      return;
    }
    migrateLocalWatchlist(user.uid).catch((e) => console.warn("watchlist migration", e.message));
    const unsubscribe = subscribeWatchlist(
      user.uid,
      (items) => dispatch(addList(items)),
      (error) => console.error("watchlist", error.message)
    );
    return unsubscribe;
  }, [user?.uid]);

  return (
    <>
      <div className="app">
        {loading ? (
          <Loading />
        ) : !user ? (
          <>
            <SignupScreen />
          </>
        ) : (
          <>
            <ScrollToTop>
              <Routes>
                <Route exact path="/" element={<HomeScreen />}></Route>
                <Route
                  exact
                  path="/profile"
                  element={<ProfileScreen />}
                ></Route>
                <Route
                  exact
                  path="/content/:mediaType/:id"
                  element={<MovieScreen />}
                ></Route>
                <Route exact path="/search" element={<SearchScreen />}></Route>
                <Route path="/ask-ai" element={<AskAIScreen />}></Route>
                <Route path="/groups" element={<GroupsScreen />}></Route>
                <Route path="/groups/:gid" element={<GroupsScreen />}></Route>
                <Route path="/chat" element={<LegacyChatRedirect />}></Route>
              </Routes>
            </ScrollToTop>
          </>
        )}
      </div>
    </>
  );
}

export default App;
