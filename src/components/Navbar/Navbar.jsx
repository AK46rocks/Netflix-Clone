import React, { useEffect, useState } from "react";
import { NavLink, useNavigate, useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { userSelector } from "../../reducers/userSlice";
import "./Navbar.css";

// One navbar for every page (profile included). Its height is the fixed --nav-h CSS variable.
const Navbar = () => {
  const navigate = useNavigate();
  const user = useSelector(userSelector);
  const [searchParams] = useSearchParams();
  const [scrolled, setScrolled] = useState(false);
  const [searchInput, setSearchInput] = useState(searchParams.get("input") || "");

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const onSearch = (e) => {
    e.preventDefault();
    const query = searchInput.trim();
    if (!query) return;
    navigate(`/search?input=${encodeURIComponent(query)}`);
  };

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
          <NavLink to="/chat" className="hnav__link">
            <i className="fa fa-wand-magic-sparkles" aria-hidden="true"></i>
            <span>Ask AI</span>
          </NavLink>
        </nav>

        <form className="hnav__search" onSubmit={onSearch} role="search">
          <i className="fa fa-search" aria-hidden="true"></i>
          <input
            type="search"
            placeholder="Search movies & shows"
            aria-label="Search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </form>

        <NavLink className="hnav__avatar" to="/profile" aria-label="Profile">
          {initial}
        </NavLink>
      </div>
    </header>
  );
};

export default Navbar;
