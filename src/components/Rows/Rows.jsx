import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import instance from "../../api/axios";
import "./Rows.css";

const IMG = "https://image.tmdb.org/t/p/";

const Rows = ({ title, fetchUrl, isLargeRow = false, mediaType }) => {
  const [movies, setMovies] = useState([]);
  const scroller = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchData = async () => {
      await instance
        .get(fetchUrl)
        .then((getData) => {
          setMovies(getData.data?.results.slice(0, 16));
          return getData;
        })
        .catch((error) => {
          return console.error(error.message);
        });
    };

    fetchData();
  }, [fetchUrl]);

  const scrollRow = (direction) => {
    const el = scroller.current;
    if (el) el.scrollBy({ left: direction * el.clientWidth * 0.85, behavior: "smooth" });
  };

  // posters for tall rows, backdrops for wide rows; skip titles that have no image
  const cards = movies
    .map((m) => ({ ...m, image: isLargeRow ? m.poster_path : m.backdrop_path || m.poster_path }))
    .filter((m) => m.image);

  if (cards.length === 0) return null;

  return (
    <section className="rows">
      <div className="rows__head">
        <h2 className="rows__title">{title}</h2>
        <div className="rows__arrows">
          <button onClick={() => scrollRow(-1)} aria-label="Scroll left">
            <i className="fa fa-chevron-left" aria-hidden="true"></i>
          </button>
          <button onClick={() => scrollRow(1)} aria-label="Scroll right">
            <i className="fa fa-chevron-right" aria-hidden="true"></i>
          </button>
        </div>
      </div>

      <div className="rows__posters" ref={scroller}>
        {cards.map((m) => {
          const name = m.title || m.name || m.original_title || m.original_name;
          const year = (m.release_date || m.first_air_date || "").slice(0, 4);
          const open = () => navigate(`/content/${m.media_type || mediaType}/${m.id}`);
          return (
            <article
              key={m.id}
              className={`rows__card ${isLargeRow ? "rows__card--poster" : "rows__card--wide"}`}
              role="link"
              tabIndex={0}
              onClick={open}
              onKeyDown={(e) => e.key === "Enter" && open()}
            >
              <img
                src={`${IMG}${isLargeRow ? "w342" : "w500"}${m.image}`}
                alt={name}
                loading="lazy"
              />
              <div className="rows__overlay">
                <span className="rows__name">{name}</span>
                <span className="rows__meta">
                  {m.vote_average > 0 && (
                    <>
                      <i className="fa fa-star" aria-hidden="true"></i> {m.vote_average.toFixed(1)}
                    </>
                  )}
                  {m.vote_average > 0 && year && " · "}
                  {year}
                </span>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};

export default Rows;
