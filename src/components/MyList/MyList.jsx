import React, { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { deleteItemFromList } from "../../actions";
import "../../styles/hulkModal.css";
import "./MyList.css";

const POSTER = "https://image.tmdb.org/t/p/w342";

const MyList = ({ favouriteMovies }) => {
  const myState = useSelector((state) => state.movieLocalStorage);
  const [, setFavList] = useState(myState?.myList);
  const dispatch = useDispatch();
  const navigate = useNavigate();

  // only entries that look like saved titles (App loads every localStorage key into the list)
  const list = (Array.isArray(myState?.myList) ? myState.myList : []).filter(
    (item) => item && item.id && (item.title || item.name)
  );

  const removeMovieFromMyList = (movieId) => {
    localStorage.removeItem(movieId);
    let movieIndex = myState.myList.findIndex((item) => item.id == movieId);
    let newList = [...myState.myList];
    if (movieIndex > -1) {
      newList.splice(movieIndex, 1);
      dispatch(deleteItemFromList(newList));
    }
    setFavList(newList);
  };

  const openTitle = (item) => {
    document.getElementById("close__modal").click();
    navigate(`/content/${item.media_type}/${item.id}`);
  };

  return (
    <div
      className="modal fade hulk-modal"
      id="openMyList"
      tabIndex="-1"
      aria-labelledby="myListLabel"
      aria-hidden="true"
    >
      <div className="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
        <div className="modal-content">
          <div className="hulk-modal__header">
            <img className="hulk-modal__logo" src="/images/hulk-logo.svg" alt="Hulk TV" />
            <h5 className="hulk-modal__title" id="myListLabel">
              My List <span>· {list.length} {list.length === 1 ? "title" : "titles"}</span>
            </h5>
            <button
              id="close__modal"
              type="button"
              className="hulk-modal__close"
              data-bs-dismiss="modal"
              aria-label="Close"
            >
              <i className="fa fa-xmark" aria-hidden="true"></i>
            </button>
          </div>

          <div className="hulk-modal__body">
            {list.length > 0 ? (
              <div className="mylist__grid">
                {list.map((item) => (
                  <div className="mylist__card" key={`${item.media_type}-${item.id}`}>
                    {item.poster_path ? (
                      <img
                        src={`${POSTER}${item.poster_path}`}
                        alt={item.title || item.name}
                        loading="lazy"
                        onClick={() => openTitle(item)}
                      />
                    ) : (
                      <div className="mylist__noposter" onClick={() => openTitle(item)}>
                        {item.title || item.name}
                      </div>
                    )}
                    <div className="mylist__overlay">
                      <span className="mylist__name">{item.title || item.name}</span>
                      <div className="mylist__actions">
                        <button className="mylist__open" onClick={() => openTitle(item)}>
                          <i className="fa fa-play" aria-hidden="true"></i> Open
                        </button>
                        <button
                          className="mylist__remove"
                          onClick={() => removeMovieFromMyList(item.id)}
                          aria-label={`Remove ${item.title || item.name} from My List`}
                          title="Remove from list"
                        >
                          <i className="fa fa-trash" aria-hidden="true"></i>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mylist__empty">
                <i className="fa fa-heart" aria-hidden="true"></i>
                <h6>Your list is empty</h6>
                <p>Tap the heart on any movie or show to save it here.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default MyList;
