import React, { useEffect } from "react";
import { useState, useRef } from "react";
import instance from "../../api/axios";
import useModalOpen from "../../hooks/useModalOpen";
import "../../styles/hulkModal.css";
import "./WatchMovieModal.css";
import LocalPlayer from "../LocalPlayer/LocalPlayer";

const PlayMovie = ({ movieId, movieType, tvSeasons, latestEpisode, title }) => {
  const iframeRef = useRef(null);
  const open = useModalOpen("streamMovie");

  const [selectedSeason, setSelectedSeason] = useState("1");
  const [selectedEpisode, setSelectedEpisode] = useState("1");
  const [selectedServer, setSelectedServer] = useState("1");
  const [epCount, setEpCount] = useState(
    !tvSeasons ? "1" : `"${tvSeasons[1]?.episode_count}"`
  );
  const [imdbId, setImdbId] = useState(0);

  useEffect(() => {
    if (movieType == "tv") {
      if (latestEpisode && selectedSeason == latestEpisode.season_number) {
        setEpCount(latestEpisode.episode_number + 1);
      } else {
        setEpCount(tvSeasons?.[selectedSeason - 1]?.episode_count + 1 || "1");
      }
    }
  }, [selectedSeason]);

  useEffect(() => {
    const API_KEY = import.meta.env.VITE_API_KEY;
    const fetchImdbIdUrl = `/${movieType}/${movieId}/external_ids?api_key=${API_KEY}`

    const fetchData = async () => {
      await instance
        .get(fetchImdbIdUrl)
        .then((getData) => {
          setImdbId(getData?.data['imdb_id']);
          return getData?.data['imdb_id'];
        })
        .catch((error) => console.error("Internet Connection Error", error));
    };

    fetchData();
  }, []);

  const movieServerList = (media_type, serverId, contentId, selectedSeason, selectedEp) => {

    if(media_type == "tv"){
      switch(serverId) {
        case "1":  
          return `https://web.nxsha.app/embed/tv/${contentId}/${selectedSeason}/${selectedEp}?lang=hindi&autoplay=false`
        case "2":
          return `https://vidsrc.sh/embed/tv?tmdb=${contentId}&season=${selectedSeason}&episode=${selectedEp}`
        case "3": 
          return `https://autoembed.sbs/embed/tv/${contentId}/${selectedSeason}/${selectedEp}`
        case "4": 
          return `https://luxki440das.com//play/${imdbId}`
        case "5": 
          return `https://multiembed.mov/?video_id=${contentId}&tmdb=1&s=${selectedSeason}&e=${selectedEp}`
        default:
          return `https://vidsrc.sh/embed/tv?tmdb=${contentId}&season=${selectedSeason}&episode=${selectedEp}`
      }
    }
    else {
      switch(serverId) {
        case "1": 
          return `https://web.nxsha.app/embed/movie/${contentId}?lang=hindi&autoplay=false`
        case "2":
          return `https://vidsrc.sh/embed/movie/${contentId}/`
        case "3": 
          return `https://autoembed.sbs/embed/movie/${contentId}`
        case "4": 
          return `https://luxki440das.com//play/${imdbId}`
        case "5": 
          return `https://multiembed.mov?video_id=${contentId}&tmdb=1`
        default:
          return `https://vidsrc.sh/embed/movie/${contentId}/`

      }
    }
  }

  const handleFullscreen = () => {
    const iframe = iframeRef.current;
  
    // 1. Safety check MUST be first
    if (!iframe) {
      console.error("Iframe ref is not available yet.");
      return;
    }
  
    // 2. Check and trigger the correct modern/vendor method safely
    if (iframe.requestFullscreen) {
      iframe.requestFullscreen();
    } else if (iframe.webkitRequestFullscreen) { /* Safari / Older Chrome */
      iframe.webkitRequestFullscreen();
    } else if (iframe.mozRequestFullScreen) { /* Older Firefox */
      iframe.mozRequestFullScreen();
    } else if (iframe.msRequestFullscreen) { /* Older IE/Edge */
      iframe.msRequestFullscreen();
    } else {
      console.error("Fullscreen API is not supported by this browser.");
    }
  };

  return (
    <div
      className="modal fade hulk-modal"
      id="streamMovie"
      tabIndex="-1"
      aria-labelledby="streamMovieLabel"
      aria-hidden="true"
    >
      <div className="modal-dialog modal-xl modal-dialog-centered">
        <div className="modal-content">
          <div className="hulk-modal__header">
            <img className="hulk-modal__logo" src="/images/hulk-logo.svg" alt="Hulk TV" />
            <h5 className="hulk-modal__title" id="streamMovieLabel">
              {title ? <>{title} <span>· Watch now</span></> : "Watch now"}
            </h5>
            <button
              type="button"
              className="hulk-modal__close"
              data-bs-dismiss="modal"
              aria-label="Close"
            >
              <i className="fa fa-xmark" aria-hidden="true"></i>
            </button>
          </div>

          <div className="hulk-modal__body">
            <div className="watch__controls">
              {movieType == "tv" && (
                <>
                  <label className="watch__field">
                    <span>Season</span>
                    <select
                      value={selectedSeason}
                      onChange={(e) => {
                        setSelectedSeason(e.target.value);
                        setSelectedEpisode("1");
                      }}
                    >
                      {tvSeasons &&
                        tvSeasons.map((season) => (
                          <option
                            key={season.season_number}
                            value={season.season_number}
                            disabled={season.episode_count == 0}
                          >
                            {season.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className="watch__field">
                    <span>Episode</span>
                    <select
                      value={selectedEpisode}
                      onChange={(e) => setSelectedEpisode(e.target.value)}
                    >
                      {Array.from(Array(epCount).keys())
                        .slice(1)
                        .map((epNo) => (
                          <option key={epNo} value={epNo}>
                            Episode {epNo}
                          </option>
                        ))}
                    </select>
                  </label>
                </>
              )}
              <label className="watch__field">
                <span>Server</span>
                <select value={selectedServer} onChange={(e) => setSelectedServer(e.target.value)}>
                  {Array.from(Array(6).keys())
                    .slice(1)
                    .map((item) => (
                      <option key={item} value={String(item)}>
                        Server {item} {item == 1 || item == 4 ? "(Multi-Lang)" : ""}
                      </option>
                    ))}
                </select>
              </label>
              <button type="button" onClick={handleFullscreen} className="fs__button">
                <i className="fa fa-expand" aria-hidden="true"></i> Fullscreen
              </button>
            </div>

            <div className="hulk-player">
              {open && (
                <iframe
                  ref={iframeRef}
                  title="Player"
                  gesture="media"
                  src={movieServerList(movieType, selectedServer, movieId, selectedSeason, selectedEpisode)}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                  allowFullScreen
                ></iframe>
              )}
            </div>
            <p className="watch__hint">
              <i className="fa fa-circle-info" aria-hidden="true"></i> Video not loading? Switch to another server.
            </p>

            <LocalPlayer active={open} />
          </div>
        </div>
      </div>
    </div>
  );
};

export default PlayMovie;
