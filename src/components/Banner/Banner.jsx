import React, { useEffect, useState } from "react";
import "./Banner.css";
import TrailerModal from "../TrailerModal/TrailerModal";
import instance from "../../api/axios";
import Loading from "../Loading/Loading";
import WatchMovieModal from "../WatchMovieModal/WatchMovieModal";
import "react-circular-progressbar/dist/styles.css";
import requests, { API_KEY } from "../../api/request";
import MyList from "../MyList/MyList";
import { useSelector } from "react-redux";
import { userSelector } from "../../reducers/userSlice";
import { addToWatchlist, removeFromWatchlist } from "../../api/watchlist";
import Progressbar from "../CircularProgressbar/ProgressBar";
import { Link } from "react-router-dom";
import ShareMovie from "../Groups/ShareMovie";

// showDetails: on the home page the hero is a random pick, so offer a link to its content page
const Banner = ({ movieId, movieType, showDetails = false }) => {
  const [movieInfo, setMovieInfo] = useState();
  const [loading, setLoading] = useState(true);
  const user = useSelector(userSelector);
  const watchlist = useSelector((state) => state.movieLocalStorage.myList);

  useEffect(() => {
    const fetchMovie = async () => {
      await instance
        .get(
          `/${movieType}/${movieId}?api_key=${API_KEY}&append_to_response=videos,release_dates`
        )
        .then((result) => {
          setMovieInfo(result?.data);
          setLoading(false);
          return result;
        })
        .catch((error) => {
          console.warn(error.message);
        });
    };
    fetchMovie();
  }, [movieId, movieType]);

  const truncate = (string, n) => {
    return string.length > n ? string.substr(0, n - 1) + `...` : string;
  };

  function calMovieRuntime(runtime) {
    let hours = Math.floor(runtime / 60);
    let minutes = runtime % 60;
    if (hours == 0) {
      return `${minutes}m`;
    } else {
      return `${hours}h ${minutes}m`;
    }
  }

  const inList =
    Array.isArray(watchlist) && watchlist.some((i) => i.id == movieId && i.media_type == movieType);

  const toggleWatchlist = () => {
    if (!user?.uid || !movieInfo) return;
    const action = inList
      ? removeFromWatchlist(user.uid, movieType, movieId)
      : addToWatchlist(user.uid, movieInfo, movieType);
    action.catch((e) => console.error("watchlist", e.message));
  };

  const title =
    movieInfo?.title || movieInfo?.name || movieInfo?.original_title || movieInfo?.original_name;
  const year = (movieInfo?.release_date || movieInfo?.first_air_date || "").substring(0, 4);
  const runtime =
    movieType == "movie"
      ? movieInfo?.runtime
      : movieInfo?.episode_run_time?.[0] || movieInfo?.last_episode_to_air?.runtime;

  return (
    <>
      {loading ? (
        <Loading />
      ) : (
        <>
          <header className="hero">
            <div
              className="hero__bg"
              style={{
                backgroundImage: `url("${requests.imageUrlPrefix}${
                  movieInfo?.backdrop_path || movieInfo?.poster_path || ""
                }")`,
              }}
            ></div>
            <div className="hero__shade"></div>

            <div className="hero__inner">
              <div className="hero__info">
                <h1 className="hero__title">{title}</h1>

                <div className="hero__meta">
                  {year && <span className="hero__pill hero__pill--solid">{year}</span>}
                  {runtime ? <span className="hero__pill">{calMovieRuntime(runtime)}</span> : null}
                  {movieInfo?.genres?.slice(0, 3).map((gen) => (
                    <span className="hero__pill" key={gen.id}>
                      {gen.name}
                    </span>
                  ))}
                </div>

                {movieInfo?.tagline && <p className="hero__tagline">“{movieInfo.tagline}”</p>}
                <p className="hero__overview">{truncate(movieInfo?.overview || "No description available.", 260)}</p>

                <div className="hero__actions">
                  <button
                    className="hero__btn hero__btn--primary"
                    data-bs-toggle="modal"
                    data-bs-target="#streamMovie"
                  >
                    <i className="fa-solid fa-play"></i> Watch Now
                  </button>
                  <button
                    className="hero__btn hero__btn--glass"
                    data-bs-toggle="modal"
                    data-bs-target="#playTrailer"
                  >
                    <i className="fa-solid fa-film"></i> Play Trailer
                  </button>
                  {showDetails && (
                    <Link className="hero__btn hero__btn--glass" to={`/content/${movieType}/${movieId}`}>
                      <i className="fa-solid fa-circle-info"></i> More Info
                    </Link>
                  )}
                  <button
                    className="hero__icon"
                    data-bs-toggle="modal"
                    data-bs-target="#openMyList"
                    title="Open My List"
                    aria-label="Open My List"
                  >
                    <i className="fa-solid fa-list"></i>
                  </button>
                  <button
                    className={`hero__icon hero__icon--heart${inList ? " is-added" : ""}`}
                    onClick={toggleWatchlist}
                    title={inList ? "In My List" : "Add to My List"}
                    aria-label={inList ? "In My List" : "Add to My List"}
                  >
                    <i className="fa-solid fa-heart"></i>
                  </button>
                  <ShareMovie info={movieInfo} mediaType={movieType} className="hero__icon" />
                </div>
              </div>

              <div className="hero__side">
                <div className="hero__score">
                  <Progressbar votes={movieInfo?.vote_average || 7.4} />
                  <span>User Score</span>
                </div>
                {!showDetails && movieInfo?.poster_path && (
                  <img
                    className="hero__poster"
                    src={`https://image.tmdb.org/t/p/w500${movieInfo.poster_path}`}
                    alt={title}
                  />
                )}
              </div>
            </div>
          </header>

          <TrailerModal embedKey={movieInfo?.videos?.results} title={title} />
          <WatchMovieModal
            movieId={movieId}
            movieType={movieType}
            title={title}
            tvSeasons={
              movieInfo?.seasons && movieInfo?.seasons[0]?.season_number == 0
                ? movieInfo?.seasons.slice(1)
                : movieInfo?.seasons
            }
            latestEpisode={movieInfo?.last_episode_to_air || false}
          />
          <MyList />
        </>
      )}
    </>
  );
};

export default Banner;
