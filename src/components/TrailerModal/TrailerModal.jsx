import React, { useMemo } from "react";
import useModalOpen from "../../hooks/useModalOpen";
import "../../styles/hulkModal.css";
import "./TrailerModal.css";

const pickTrailer = (videos) => {
  const youtube = videos.filter((v) => v.site === "YouTube" || !v.site);
  return (
    youtube.find((v) => v.name === "Official Trailer") ||
    youtube.find((v) => v.type === "Trailer") ||
    youtube[0]
  );
};

const Modal = ({ embedKey = [], title }) => {
  const open = useModalOpen("playTrailer");
  const trailer = useMemo(() => pickTrailer(embedKey), [embedKey]);

  return (
    <div
      className="modal fade hulk-modal"
      id="playTrailer"
      tabIndex="-1"
      aria-labelledby="playTrailerLabel"
      aria-hidden="true"
    >
      <div className="modal-dialog modal-lg modal-dialog-centered">
        <div className="modal-content">
          <div className="hulk-modal__header">
            <img className="hulk-modal__logo" src="/images/hulk-logo.svg" alt="Hulk TV" />
            <h5 className="hulk-modal__title" id="playTrailerLabel">
              {title ? <>{title} <span>· Trailer</span></> : "Trailer"}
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
            <div className="hulk-player">
              {!trailer ? (
                <div className="hulk-player__empty">
                  <i className="fa fa-film" aria-hidden="true"></i>
                  <strong>No trailer available</strong>
                  <span>We couldn't find a trailer for this title.</span>
                </div>
              ) : (
                open && (
                  <iframe
                    title="Trailer"
                    allow="autoplay; fullscreen; picture-in-picture"
                    allowFullScreen
                    src={`https://www.youtube.com/embed/${trailer.key}?autoplay=1&rel=0&modestbranding=1`}
                  ></iframe>
                )
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Modal;
