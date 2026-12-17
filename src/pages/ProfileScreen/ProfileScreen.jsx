import React from "react";
import "./ProfileScreen.css";
import Navbar from "../../components/Navbar/Navbar";
import { getAuth, signOut } from "firebase/auth";
import { useSelector } from "react-redux";
import { userSelector } from "../../reducers/userSlice";

const ProfileScreen = () => {
  const user = useSelector(userSelector);
  const name = user?.displayName || "User";
  const initial = (name || user?.email || "U").trim().charAt(0).toUpperCase();

  const userSignOut = () => {
    signOut(getAuth())
      .then(() => {
        window.location.href = "/";
      })
      .catch((error) => {
        console.error(error.message);
      });
  };

  return (
    <div className="profileScreen">
      <Navbar />

      <main className="profile">
        <section className="profile__card">
          <div className="profile__avatar" aria-hidden="true">
            {initial}
          </div>
          <h1 className="profile__name">{name}</h1>
          <p className="profile__tag">Hulk TV member</p>

          <dl className="profile__fields">
            <div className="profile__field">
              <dt>
                <i className="fa fa-user" aria-hidden="true"></i> Name
              </dt>
              <dd>{name}</dd>
            </div>
            <div className="profile__field">
              <dt>
                <i className="fa fa-envelope" aria-hidden="true"></i> Email
              </dt>
              <dd>{user?.email}</dd>
            </div>
          </dl>

          <button className="profile__signOut" onClick={userSignOut}>
            <i className="fa fa-right-from-bracket" aria-hidden="true"></i> Sign out
          </button>
        </section>
      </main>
    </div>
  );
};

export default ProfileScreen;
