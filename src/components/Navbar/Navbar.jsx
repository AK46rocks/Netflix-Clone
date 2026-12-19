import React, { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { useSelector } from "react-redux";
import { userSelector } from "../../reducers/userSlice";
import SearchBox from "./SearchBox";
import "./Navbar.css";

// One navbar for every page (profile included). Its height is the fixed --nav-h CSS variable.
const Navbar = () => {
  const user = useSelector(userSelector);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const initial = (user?.displayName || user?.email || "U").trim().charAt(0).toUpperCase();

  return (
    <header className={`hnav${scrolled ? " hnav--solid" : ""}`}>
      <div className="hnav__inner">
        <NavLink className="hnav__brand" to="/" aria-label="Hulk TV home">
          <img src="/images/hulk-logo.svg" alt="Hulk TV" />
        </NavLink>

        <nav className="hnav__links">
          <NavLink to="/" end className="hnav__link">
            <i className="fa fa-house" aria-hidden="true"></i>
            <span>Home</span>
          </NavLink>
          <NavLink to="/ask-ai" className="hnav__link">
            <i className="fa fa-wand-magic-sparkles" aria-hidden="true"></i>
            <span>Ask AI</span>
          </NavLink>
          <NavLink to="/groups" className="hnav__link">
            <i className="fa fa-user-group" aria-hidden="true"></i>
            <span>Groups</span>
          </NavLink>
        </nav>

        <SearchBox />

        <NavLink className="hnav__avatar" to="/profile" aria-label="Profile">
          {initial}
        </NavLink>
      </div>
    </header>
  );
};

export default Navbar;
