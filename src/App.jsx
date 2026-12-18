import { Route, Routes } from "react-router-dom";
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
import ChatScreen from "./pages/ChatScreen/ChatScreen";
import AdBlockerTest from "./pages/AdBlockerTest/AdBlockerTest";
import { addList } from "./actions";
import { migrateLocalWatchlist, subscribeWatchlist } from "./api/watchlist";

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
                <Route exact path="/chat" element={<ChatScreen />}></Route>
                <Route exact path="/ad-blocker-test" element={<AdBlockerTest />}></Route>
              </Routes>
            </ScrollToTop>
          </>
        )}
      </div>
    </>
  );
}

export default App;
