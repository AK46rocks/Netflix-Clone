import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { fetchSuggestions } from "../../api/searchSuggest";
import "./SearchBox.css";

const DEBOUNCE_MS = 300;

const SearchBox = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [input, setInput] = useState(searchParams.get("input") || "");
  const [items, setItems] = useState([]);
  const [approximate, setApproximate] = useState(false);
  const [status, setStatus] = useState("idle"); // idle | loading | done | error
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1); // highlighted row (-1 = none)
  const boxRef = useRef(null);

  const query = input.trim();

  // Debounced lookup. The cleanup aborts the previous request, so a slow old answer can never
  // overwrite the results of what the user typed afterwards.
  useEffect(() => {
    if (query.length < 2) {
      setItems([]);
      setStatus("idle");
      return;
    }
    const controller = new AbortController();
    setStatus("loading");
    const timer = setTimeout(async () => {
      try {
        const res = await fetchSuggestions(query, controller.signal);
        setItems(res.items);
        setApproximate(res.approximate);
        setActive(-1);
        setStatus("done");
      } catch (e) {
        if (e.name !== "CanceledError" && e.name !== "AbortError") setStatus("error");
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  // close when clicking outside
  useEffect(() => {
    const onDown = (e) => boxRef.current && !boxRef.current.contains(e.target) && setOpen(false);
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const goToResults = () => {
    if (!query) return;
    setOpen(false);
    navigate(`/search?input=${encodeURIComponent(query)}`);
  };

  const goToTitle = (item) => {
    setOpen(false);
    navigate(`/content/${item.media_type}/${item.id}`);
  };

  const onSubmit = (e) => {
    e.preventDefault();
    if (open && active >= 0 && items[active]) goToTitle(items[active]);
    else goToResults();
  };

  const onKeyDown = (e) => {
    if (e.key === "Escape") {
      setOpen(false);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!items.length) return;
      e.preventDefault();
      setOpen(true);
      const step = e.key === "ArrowDown" ? 1 : -1;
      const total = items.length + 1; // the suggestions plus the "See all results" row
      setActive((a) => {
        const next = a + step;
        return next < 0 ? total - 1 : next % total;
      });
    }
  };

  const showPanel = open && query.length >= 2;

  return (
    <div className="hnav__search" ref={boxRef}>
      <form className="hnav__field" onSubmit={onSubmit} role="search">
        <i className="fa fa-search" aria-hidden="true"></i>
        <input
          type="search"
          placeholder="Search movies & shows"
          aria-label="Search"
          role="combobox"
          aria-expanded={showPanel}
          aria-controls="search-suggestions"
          aria-activedescendant={active >= 0 ? `suggestion-${active}` : undefined}
          autoComplete="off"
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
        />
      </form>

      {showPanel && (
        <ul className="suggest" id="search-suggestions" role="listbox">
          {status === "loading" && items.length === 0 && (
            <li className="suggest__msg">
              <span className="suggest__spinner"></span> Searching…
            </li>
          )}
          {status === "error" && <li className="suggest__msg">Couldn't reach the search service. Try again.</li>}
          {status === "done" && items.length === 0 && (
            <li className="suggest__msg">No matches for “{query}”. Try a different spelling.</li>
          )}
          {approximate && items.length > 0 && (
            <li className="suggest__hint">Showing closest matches for “{query}”</li>
          )}

          {items.map((item, i) => (
            <li
              key={`${item.media_type}-${item.id}`}
              id={`suggestion-${i}`}
              role="option"
              aria-selected={i === active}
              className={`suggest__item${i === active ? " is-active" : ""}`}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => e.preventDefault()} /* keep focus in the input */
              onClick={() => goToTitle(item)}
            >
              <img src={item.poster} alt="" loading="lazy" />
              <span className="suggest__text">
                <span className="suggest__title">{item.title}</span>
                <span className="suggest__meta">
                  {item.year && `${item.year} · `}
                  {item.media_type === "tv" ? "TV show" : "Movie"}
                </span>
              </span>
            </li>
          ))}

          {items.length > 0 && (
            <li
              id={`suggestion-${items.length}`}
              role="option"
              aria-selected={active === items.length}
              className={`suggest__all${active === items.length ? " is-active" : ""}`}
              onMouseEnter={() => setActive(items.length)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={goToResults}
            >
              <i className="fa fa-search" aria-hidden="true"></i> See all results for “{query}”
            </li>
          )}
        </ul>
      )}
    </div>
  );
};

export default SearchBox;
