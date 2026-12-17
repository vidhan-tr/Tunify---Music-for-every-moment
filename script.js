"use strict";

const audio = document.querySelector("#audio-player");
const elements = {
  albumGrid: document.querySelector("#album-grid"),
  currentTime: document.querySelector("#current-time"),
  durationTime: document.querySelector("#duration-time"),
  favoriteButton: document.querySelector("#player-favorite"),
  featuredSection: document.querySelector("#featured-section"),
  loading: document.querySelector("#loading-indicator"),
  muteButton: document.querySelector("#mute-button"),
  playerArtist: document.querySelector("#player-artist"),
  playerCover: document.querySelector("#player-cover"),
  playerStatus: document.querySelector("#player-status"),
  playerTitle: document.querySelector("#player-title"),
  playButton: document.querySelector("#play-button"),
  playIcon: document.querySelector("#play-icon"),
  playlistHero: document.querySelector("#playlist-hero"),
  playlistSection: document.querySelector("#playlist-section"),
  recentList: document.querySelector("#recent-list"),
  repeatButton: document.querySelector("#repeat-button"),
  repeatOne: document.querySelector("#repeat-one"),
  searchHeading: document.querySelector("#search-heading"),
  searchInput: document.querySelector("#search-input"),
  searchResults: document.querySelector("#search-results"),
  searchResultsSection: document.querySelector("#search-results-section"),
  seekbar: document.querySelector("#seekbar"),
  seekbarProgress: document.querySelector("#seekbar-progress"),
  seekbarThumb: document.querySelector("#seekbar-thumb"),
  sidebar: document.querySelector("#sidebar"),
  sidebarPlaylists: document.querySelector("#sidebar-playlists"),
  shuffleButton: document.querySelector("#shuffle-button"),
  trackList: document.querySelector("#track-list"),
  volumeSlider: document.querySelector("#volume-slider"),
  libraryCount: document.querySelector("#library-count")
};

const preferences = {
  favorites: "tunify:favorites",
  recent: "tunify:recent",
  volume: "tunify:volume",
  shuffle: "tunify:shuffle",
  repeat: "tunify:repeat"
};

function readPreference(key, fallback) {
  try {
    const saved = localStorage.getItem(key);
    return saved === null ? fallback : JSON.parse(saved);
  } catch {
    return fallback;
  }
}

function savePreference(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    elements.playerStatus.textContent = "Could not save this preference.";
  }
}

const savedFavorites = readPreference(preferences.favorites, []);
const validRepeatModes = ["off", "all", "one"];
const savedRepeat = readPreference(preferences.repeat, "off");
const state = {
  playlists: [],
  currentPlaylistId: null,
  currentTrackIndex: -1,
  favorites: new Set(Array.isArray(savedFavorites) ? savedFavorites : []),
  recent: Array.isArray(readPreference(preferences.recent, []))
    ? readPreference(preferences.recent, []).filter((item) => item && item.playlistId && item.file)
    : [],
  shuffle: readPreference(preferences.shuffle, false) === true,
  shufflePlaylistId: null,
  shuffleQueue: [],
  shufflePosition: -1,
  repeat: validRepeatModes.includes(savedRepeat) ? savedRepeat : "off",
  isSeeking: false
};

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.floor(seconds % 60);
  return `${minutes}:${String(remainder).padStart(2, "0")}`;
}

function getCurrentPlaylist() {
  return state.playlists.find((playlist) => playlist.id === state.currentPlaylistId) || null;
}

function getCurrentTrack() {
  const playlist = getCurrentPlaylist();
  return playlist ? playlist.tracks[state.currentTrackIndex] || null : null;
}

function createShuffleQueue(playlistId, firstIndex) {
  const playlist = state.playlists.find((candidate) => candidate.id === playlistId);
  if (!playlist) return;
  const queue = playlist.tracks.map((_, index) => index);
  for (let index = queue.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [queue[index], queue[swapIndex]] = [queue[swapIndex], queue[index]];
  }
  const firstPosition = queue.indexOf(firstIndex);
  if (firstPosition > 0) {
    queue.splice(firstPosition, 1);
    queue.unshift(firstIndex);
  }
  state.shufflePlaylistId = playlistId;
  state.shuffleQueue = queue;
  state.shufflePosition = queue.indexOf(firstIndex);
}

function trackKey(playlistId, file) {
  return `${playlistId}/${file}`;
}

function getTrackUrl(playlist, track) {
  return new URL(
    `songs/${encodeURIComponent(playlist.id)}/${encodeURIComponent(track.file)}`,
    document.baseURI
  ).href;
}

function getCoverUrl(playlist) {
  return new URL(
    `songs/${encodeURIComponent(playlist.id)}/${encodeURIComponent(playlist.cover)}`,
    document.baseURI
  ).href;
}

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function setPlayerStatus(message) {
  elements.playerStatus.textContent = message;
}

function updatePlayButton() {
  const hasTrack = Boolean(getCurrentTrack());
  elements.playButton.disabled = !hasTrack;
  elements.playIcon.textContent = audio.paused ? "▶" : "Ⅱ";
  elements.playButton.setAttribute("aria-label", audio.paused ? "Play" : "Pause");
}

function updateFavoriteButton() {
  const track = getCurrentTrack();
  const playlist = getCurrentPlaylist();
  const isFavorite = Boolean(track && playlist && state.favorites.has(trackKey(playlist.id, track.file)));
  elements.favoriteButton.textContent = isFavorite ? "♥" : "♡";
  elements.favoriteButton.classList.toggle("is-favorite", isFavorite);
  elements.favoriteButton.setAttribute("aria-pressed", String(isFavorite));
  elements.favoriteButton.setAttribute("aria-label", isFavorite ? "Remove from favourites" : "Add to favourites");
}

function updatePlaylistSelection() {
  document.querySelectorAll("[data-playlist-id]").forEach((item) => {
    item.classList.toggle("active", item.dataset.playlistId === state.currentPlaylistId);
  });
  document.querySelectorAll("#track-list .track-row").forEach((row) => {
    const isCurrent = Number(row.dataset.trackIndex) === state.currentTrackIndex;
    row.classList.toggle("is-playing", isCurrent && !audio.paused);
    row.classList.toggle("is-current", isCurrent);
  });
}

function updateRepeatControls() {
  const labels = {
    off: "Enable repeat playlist",
    all: "Enable repeat one",
    one: "Turn repeat off"
  };
  elements.repeatButton.setAttribute("aria-label", labels[state.repeat]);
  elements.repeatButton.setAttribute("aria-pressed", String(state.repeat !== "off"));
  elements.repeatButton.classList.toggle("is-active", state.repeat !== "off");
  elements.repeatOne.hidden = state.repeat !== "one";
}

function updateShuffleControl() {
  elements.shuffleButton.setAttribute("aria-label", state.shuffle ? "Disable shuffle" : "Enable shuffle");
  elements.shuffleButton.setAttribute("aria-pressed", String(state.shuffle));
  elements.shuffleButton.classList.toggle("is-active", state.shuffle);
}

function renderPlaylists() {
  elements.albumGrid.replaceChildren();
  elements.sidebarPlaylists.replaceChildren();
  elements.libraryCount.textContent = String(state.playlists.length);

  if (state.playlists.length === 0) {
    elements.albumGrid.append(makeElement("p", "empty-note", "No playlists are available yet."));
    elements.sidebarPlaylists.append(makeElement("p", "muted small", "No playlists found."));
    return;
  }

  const cardFragment = document.createDocumentFragment();
  const sidebarFragment = document.createDocumentFragment();
  state.playlists.forEach((playlist) => {
    const card = makeElement("button", "album-card");
    card.type = "button";
    card.dataset.playlistId = playlist.id;
    card.setAttribute("aria-label", `Open playlist ${playlist.title}`);
    const cover = makeElement("img", "album-cover");
    cover.src = getCoverUrl(playlist);
    cover.alt = `${playlist.title} cover`;
    cover.loading = "lazy";
    cover.onerror = () => {
      cover.onerror = null;
      cover.src = "PlaylistAlbum.jpg";
    };
    const playBadge = makeElement("span", "album-play", "▶");
    playBadge.setAttribute("aria-hidden", "true");
    const title = makeElement("span", "album-title", playlist.title);
    const description = makeElement("span", "album-description", playlist.description);
    const count = makeElement("span", "album-track-count", `${playlist.tracks.length} ${playlist.tracks.length === 1 ? "song" : "songs"}`);
    card.append(cover, playBadge, title, description, count);
    cardFragment.append(card);

    const sidebarItem = makeElement("button", "sidebar-playlist");
    sidebarItem.type = "button";
    sidebarItem.dataset.playlistId = playlist.id;
    const sidebarCover = makeElement("img", "", "");
    sidebarCover.src = getCoverUrl(playlist);
    sidebarCover.alt = "";
    sidebarCover.loading = "lazy";
    sidebarCover.onerror = () => {
      sidebarCover.onerror = null;
      sidebarCover.src = "PlaylistAlbum.jpg";
    };
    const sidebarCopy = makeElement("span", "sidebar-playlist-copy");
    sidebarCopy.append(
      makeElement("span", "sidebar-playlist-title", playlist.title),
      makeElement("span", "sidebar-playlist-subtitle", `${playlist.tracks.length} songs`)
    );
    sidebarItem.append(sidebarCover, sidebarCopy);
    sidebarFragment.append(sidebarItem);
  });
  elements.albumGrid.append(cardFragment);
  elements.sidebarPlaylists.append(sidebarFragment);
  updatePlaylistSelection();
}

function renderTrackList() {
  const playlist = getCurrentPlaylist();
  elements.trackList.replaceChildren();
  if (!playlist) return;

  if (playlist.tracks.length === 0) {
    elements.trackList.append(makeElement("p", "empty-note", "This playlist has no songs."));
    return;
  }

  const fragment = document.createDocumentFragment();
  playlist.tracks.forEach((track, index) => {
    const row = makeElement("div", "track-row");
    row.dataset.trackIndex = String(index);
    row.setAttribute("role", "listitem");
    row.setAttribute("tabindex", "0");
    row.setAttribute("aria-label", `Play ${track.title}`);
    const indexCell = makeElement("span", "track-number");
    const number = makeElement("span", "track-index-text", String(index + 1));
    const equalizer = makeElement("span", "equalizer");
    equalizer.setAttribute("aria-hidden", "true");
    equalizer.append(makeElement("i"), makeElement("i"), makeElement("i"));
    indexCell.append(number, equalizer);
    const titleCell = makeElement("span", "track-main");
    const trackTitle = makeElement("span", "track-title", track.title);
    const trackAlbum = makeElement("span", "track-album", playlist.title);
    titleCell.append(trackTitle, trackAlbum);
    const duration = makeElement("span", "track-duration", track.duration ? formatTime(track.duration) : "—:——");
    const favorite = makeElement("button", "track-favorite", "♡");
    favorite.type = "button";
    favorite.dataset.favoriteIndex = String(index);
    favorite.setAttribute("aria-label", `Add ${track.title} to favourites`);
    favorite.setAttribute("aria-pressed", "false");
    row.append(indexCell, titleCell, duration, favorite);
    fragment.append(row);
  });
  elements.trackList.append(fragment);
  updatePlaylistSelection();
  updateTrackFavoriteButtons();
}

function renderPlaylistHero() {
  const playlist = getCurrentPlaylist();
  if (!playlist) {
    elements.playlistSection.hidden = true;
    return;
  }
  elements.playlistSection.hidden = false;
  elements.playlistHero.replaceChildren();

  const cover = makeElement("img", "playlist-hero-cover");
  cover.src = getCoverUrl(playlist);
  cover.alt = `${playlist.title} cover`;
  cover.onerror = () => {
    cover.onerror = null;
    cover.src = "PlaylistAlbum.jpg";
  };
  const copy = makeElement("div", "playlist-hero-copy");
  copy.append(
    makeElement("p", "eyebrow", "YOUR PLAYLIST"),
    makeElement("h2", "playlist-hero-title", playlist.title),
    makeElement("p", "playlist-hero-description", playlist.description),
    makeElement("p", "playlist-hero-count", `${playlist.tracks.length} ${playlist.tracks.length === 1 ? "song" : "songs"} · Tunify Library`)
  );
  const play = makeElement("button", "hero-play-button", "▶");
  play.type = "button";
  play.dataset.playlistPlay = playlist.id;
  play.setAttribute("aria-label", `Play ${playlist.title}`);
  elements.playlistHero.append(cover, copy, play);
}

function updateTrackFavoriteButtons() {
  const playlist = getCurrentPlaylist();
  if (!playlist) return;
  elements.trackList.querySelectorAll("[data-favorite-index]").forEach((button) => {
    const track = playlist.tracks[Number(button.dataset.favoriteIndex)];
    const liked = track && state.favorites.has(trackKey(playlist.id, track.file));
    button.textContent = liked ? "♥" : "♡";
    button.classList.toggle("is-favorite", Boolean(liked));
    button.setAttribute("aria-pressed", String(Boolean(liked)));
    if (track) button.setAttribute("aria-label", `${liked ? "Remove" : "Add"} ${track.title} ${liked ? "from" : "to"} favourites`);
  });
}

function renderRecent() {
  elements.recentList.replaceChildren();
  const recentTracks = state.recent
    .map((item) => {
      const playlist = state.playlists.find((candidate) => candidate.id === item.playlistId);
      const track = playlist && playlist.tracks.find((candidate) => candidate.file === item.file);
      return playlist && track ? { playlist, track } : null;
    })
    .filter(Boolean)
    .slice(0, 6);

  if (recentTracks.length === 0) {
    elements.recentList.append(makeElement("p", "empty-note", "Your listening history will show up here."));
    return;
  }

  const fragment = document.createDocumentFragment();
  recentTracks.forEach(({ playlist, track }) => {
    const item = makeElement("button", "recent-item");
    item.type = "button";
    item.dataset.playlistId = playlist.id;
    item.dataset.trackFile = track.file;
    const cover = makeElement("img", "recent-cover");
    cover.src = getCoverUrl(playlist);
    cover.alt = "";
    cover.loading = "lazy";
    cover.onerror = () => {
      cover.onerror = null;
      cover.src = "PlaylistAlbum.jpg";
    };
    const copy = makeElement("span", "recent-copy");
    copy.append(makeElement("span", "recent-title", track.title), makeElement("span", "recent-subtitle", playlist.title));
    item.append(cover, copy, makeElement("span", "recent-play", "▶"));
    fragment.append(item);
  });
  elements.recentList.append(fragment);
}

function renderSearchResults(query) {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  elements.searchResults.replaceChildren();
  elements.searchHeading.textContent = normalizedQuery ? `Results for “${query.trim()}”` : "Search results";
  elements.searchResultsSection.hidden = !normalizedQuery;
  elements.featuredSection.hidden = Boolean(normalizedQuery);
  elements.recentList.closest(".recent-section").hidden = Boolean(normalizedQuery);
  elements.playlistSection.hidden = Boolean(normalizedQuery) || !state.currentPlaylistId;
  if (!normalizedQuery) return;

  const matches = [];
  state.playlists.forEach((playlist) => {
    playlist.tracks.forEach((track, index) => {
      if (`${track.title} ${playlist.title} ${playlist.description}`.toLocaleLowerCase().includes(normalizedQuery)) {
        matches.push({ playlist, track, index });
      }
    });
  });

  if (matches.length === 0) {
    elements.searchResults.append(makeElement("p", "empty-note", "No songs or playlists match that search."));
    return;
  }
  const fragment = document.createDocumentFragment();
  matches.forEach(({ playlist, track, index }) => {
    const result = makeElement("button", "search-result");
    result.type = "button";
    result.dataset.playlistId = playlist.id;
    result.dataset.trackIndex = String(index);
    const cover = makeElement("img", "search-result-cover");
    cover.src = getCoverUrl(playlist);
    cover.alt = "";
    cover.onerror = () => {
      cover.onerror = null;
      cover.src = "PlaylistAlbum.jpg";
    };
    const copy = makeElement("span", "search-result-copy");
    copy.append(makeElement("span", "search-result-title", track.title), makeElement("span", "search-result-subtitle", playlist.title));
    result.append(cover, copy, makeElement("span", "search-result-play", "▶"));
    fragment.append(result);
  });
  elements.searchResults.append(fragment);
}

function selectPlaylist(playlistId) {
  
console.log("Playlist elements:", {
    seekbarProgress: elements.seekbarProgress,
    seekbarThumb: elements.seekbarThumb,
    seekbar: elements.seekbar,
    playlistSection: elements.playlistSection,
    searchInput: elements.searchInput
});






  
  const playlist = state.playlists.find((candidate) => candidate.id === playlistId);
  if (!playlist) return;
  state.currentPlaylistId = playlist.id;
  state.currentTrackIndex = -1;
  state.shufflePlaylistId = null;
  state.shuffleQueue = [];
  state.shufflePosition = -1;
  audio.pause();
  audio.removeAttribute("src");
  audio.load();
  elements.playerTitle.textContent = "Choose a song to begin";
  elements.playerArtist.textContent = playlist.title;
  elements.playerCover.src = getCoverUrl(playlist);
  elements.playerCover.onerror = () => {
    elements.playerCover.onerror = null;
    elements.playerCover.src = "PlaylistAlbum.jpg";
  };
  elements.currentTime.textContent = "0:00";
  elements.durationTime.textContent = "0:00";
  elements.seekbarProgress.style.width = "0%";
  elements.seekbarThumb.style.left = "0%";
  elements.seekbar.setAttribute("aria-valuemax", "0");
  elements.seekbar.setAttribute("aria-valuenow", "0");
  setPlayerStatus("");
  renderPlaylistHero();
  renderTrackList();
  updateFavoriteButton();
  updatePlayButton();
  updatePlaylistSelection();
  elements.playlistSection.hidden = Boolean(elements.searchInput.value.trim());
}

function setCurrentTrack(playlistId, index) {
  const playlist = state.playlists.find((candidate) => candidate.id === playlistId);
  const track = playlist && playlist.tracks[index];
  if (!playlist || !track) {
    setPlayerStatus("That song is not available.");
    return;
  }

  state.currentPlaylistId = playlist.id;
  state.currentTrackIndex = index;
  if (state.shuffle) {
    if (state.shufflePlaylistId !== playlist.id || state.shuffleQueue.length !== playlist.tracks.length) {
      createShuffleQueue(playlist.id, index);
    } else {
      state.shufflePosition = state.shuffleQueue.indexOf(index);
    }
  }
  audio.pause();
  audio.src = getTrackUrl(playlist, track);
  audio.load();
  elements.playerTitle.textContent = track.title;
  elements.playerArtist.textContent = playlist.title;
  elements.playerCover.src = getCoverUrl(playlist);
  elements.playerCover.onerror = () => {
    elements.playerCover.onerror = null;
    elements.playerCover.src = "PlaylistAlbum.jpg";
  };
  elements.currentTime.textContent = "0:00";
  elements.durationTime.textContent = "0:00";
  elements.seekbarProgress.style.width = "0%";
  elements.seekbarThumb.style.left = "0%";
  elements.seekbar.setAttribute("aria-valuemax", "0");
  elements.seekbar.setAttribute("aria-valuenow", "0");
  setPlayerStatus("");
  renderPlaylistHero();
  renderTrackList();
  updateFavoriteButton();
  updatePlayButton();
  updatePlaylistSelection();
  elements.playlistSection.hidden = Boolean(elements.searchInput.value.trim());
  playAudio();
}

async function playAudio() {
  if (!getCurrentTrack()) {
    setPlayerStatus("Choose a playlist and song first.");
    return;
  }
  try {
    await audio.play();
    setPlayerStatus("");
  } catch (error) {
    if (error.name === "NotAllowedError") {
      setPlayerStatus("Press play to start listening.");
    } else {
      setPlayerStatus("Unable to play this song.");
      console.error("Audio playback failed:", error);
    }
    updatePlayButton();
  }
}

function playNext(direction, automatic) {
  const playlist = getCurrentPlaylist();
  if (!playlist || state.currentTrackIndex < 0 || playlist.tracks.length === 0) {
    if (automatic) setPlayerStatus("Choose a song to continue.");
    return;
  }

  const length = playlist.tracks.length;
  let nextIndex = state.currentTrackIndex + direction;
  if (state.shuffle && length > 1) {
    if (state.shufflePlaylistId !== playlist.id || state.shuffleQueue.length !== length) {
      createShuffleQueue(playlist.id, state.currentTrackIndex);
    }
    let nextPosition = state.shufflePosition + direction;
    if (nextPosition < 0 || nextPosition >= length) {
      if (state.repeat === "all") nextPosition = (nextPosition + length) % length;
      else {
        if (automatic) setPlayerStatus("End of playlist.");
        return;
      }
    }
    nextIndex = state.shuffleQueue[nextPosition];
  } else if (nextIndex < 0 || nextIndex >= length) {
    if (state.repeat === "all") nextIndex = (nextIndex + length) % length;
    else {
      if (automatic) setPlayerStatus("End of playlist.");
      return;
    }
  }
  setCurrentTrack(playlist.id, nextIndex);
}

function toggleFavorite(playlistId, track) {
  if (!playlistId || !track) return;
  const key = trackKey(playlistId, track.file);
  if (state.favorites.has(key)) state.favorites.delete(key);
  else state.favorites.add(key);
  savePreference(preferences.favorites, Array.from(state.favorites));
  updateFavoriteButton();
  updateTrackFavoriteButtons();
}

function updateTimeline() {
  const currentTime = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
  const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
  const progress = duration > 0 ? Math.min((currentTime / duration) * 100, 100) : 0;
  elements.currentTime.textContent = formatTime(currentTime);
  elements.durationTime.textContent = formatTime(duration);
  elements.seekbarProgress.style.width = `${progress}%`;
  elements.seekbarThumb.style.left = `${progress}%`;
  elements.seekbar.setAttribute("aria-valuemax", String(Math.floor(duration)));
  elements.seekbar.setAttribute("aria-valuenow", String(Math.floor(currentTime)));
}

function seekFromPointer(event) {
  if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
  const bounds = elements.seekbar.getBoundingClientRect();
  const ratio = Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width));
  audio.currentTime = ratio * audio.duration;
  updateTimeline();
}

function setVolume(value) {
  const volume = Math.min(1, Math.max(0, value));
  audio.volume = volume;
  audio.muted = volume === 0;
  elements.volumeSlider.value = String(Math.round(volume * 100));
  elements.muteButton.textContent = audio.muted ? "◌" : "◖";
  elements.muteButton.setAttribute("aria-label", audio.muted ? "Unmute" : "Mute");
  savePreference(preferences.volume, volume);
}

async function loadLibrary() {
  elements.albumGrid.replaceChildren(makeElement("p", "muted", "Loading your playlists…"));
  try {
    const response = await fetch("songs/playlists.json");
    if (!response.ok) throw new Error(`Playlist manifest returned ${response.status}`);
    const manifest = await response.json();
    if (!Array.isArray(manifest.playlists)) throw new Error("Playlist manifest has no playlists array");

    state.playlists = manifest.playlists
      .filter((playlist) => playlist && typeof playlist.id === "string" && Array.isArray(playlist.tracks))
      .map((playlist) => ({
        id: playlist.id,
        title: String(playlist.title || playlist.id),
        description: String(playlist.description || ""),
        cover: String(playlist.cover || "cover.jpg"),
        tracks: playlist.tracks
          .filter((track) => track && typeof track.file === "string")
          .map((track) => ({
            file: track.file,
            title: String(track.title || track.file.replace(/\.mp3$/i, "")),
            duration: Number.isFinite(track.duration) ? track.duration : null
          }))
      }));

    renderPlaylists();
    renderRecent();
    if (state.playlists.length > 0) selectPlaylist(state.playlists[0].id);
    else {
      elements.albumGrid.replaceChildren(makeElement("p", "empty-note", "Add playlists to songs/playlists.json to see them here."));
      elements.sidebarPlaylists.replaceChildren(makeElement("p", "muted small", "No playlists found."));
    }
    renderSearchResults(elements.searchInput.value);
  } catch (error) {
    console.error("Unable to load playlists:", error);
    elements.albumGrid.replaceChildren(makeElement("p", "empty-note", "Could not load playlists. Run Tunify from a local web server and check songs/playlists.json."));
    elements.sidebarPlaylists.replaceChildren(makeElement("p", "muted small", "Library unavailable."));
  }
}

elements.playButton.addEventListener("click", () => {
  if (audio.paused) playAudio();
  else audio.pause();
});
document.querySelector("#previous-button").addEventListener("click", () => playNext(-1, false));
document.querySelector("#next-button").addEventListener("click", () => playNext(1, false));

audio.addEventListener("play", () => {
  updatePlayButton();
  updatePlaylistSelection();
  const playlist = getCurrentPlaylist();
  const track = getCurrentTrack();
  if (playlist && track) {
    const recentItem = { playlistId: playlist.id, file: track.file };
    state.recent = [recentItem, ...state.recent.filter((item) => trackKey(item.playlistId, item.file) !== trackKey(playlist.id, track.file))].slice(0, 12);
    savePreference(preferences.recent, state.recent);
    renderRecent();
  }
});
audio.addEventListener("pause", () => {
  updatePlayButton();
  updatePlaylistSelection();
});
audio.addEventListener("waiting", () => {
  elements.loading.hidden = false;
  setPlayerStatus("Loading audio…");
});
audio.addEventListener("stalled", () => {
  elements.loading.hidden = false;
  setPlayerStatus("Audio is taking longer than expected to load…");
});
audio.addEventListener("canplay", () => {
  elements.loading.hidden = true;
  setPlayerStatus("");
});
audio.addEventListener("playing", () => {
  elements.loading.hidden = true;
  setPlayerStatus("");
});
audio.addEventListener("loadedmetadata", () => {
  updateTimeline();
  const track = getCurrentTrack();
  if (track && Number.isFinite(audio.duration)) track.duration = audio.duration;
  renderTrackList();
});
audio.addEventListener("durationchange", updateTimeline);
audio.addEventListener("timeupdate", updateTimeline);
audio.addEventListener("ended", () => {
  if (state.repeat === "one") {
    audio.currentTime = 0;
    playAudio();
  } else {
    playNext(1, true);
  }
});
audio.addEventListener("error", () => {
  elements.loading.hidden = true;
  if (audio.currentSrc) {
    setPlayerStatus("This audio file could not be loaded.");
    console.error("Audio file could not be loaded:", audio.currentSrc, audio.error);
  }
  updatePlayButton();
});

elements.albumGrid.addEventListener("click", (event) => {
  const card = event.target.closest("[data-playlist-id]");
  if (!card) return;
  selectPlaylist(card.dataset.playlistId);
  elements.sidebar.classList.remove("is-open");
  document.querySelector("#sidebar-scrim").classList.remove("is-visible");
  if (getCurrentPlaylist().tracks.length > 0) setCurrentTrack(card.dataset.playlistId, 0);
});
elements.sidebarPlaylists.addEventListener("click", (event) => {
  const item = event.target.closest("[data-playlist-id]");
  if (item) {
    selectPlaylist(item.dataset.playlistId);
    elements.sidebar.classList.remove("is-open");
    document.querySelector("#sidebar-scrim").classList.remove("is-visible");
  }
});
elements.playlistHero.addEventListener("click", (event) => {
  const button = event.target.closest("[data-playlist-play]");
  const playlist = getCurrentPlaylist();
  if (button && playlist && playlist.tracks.length > 0) setCurrentTrack(playlist.id, 0);
});
elements.trackList.addEventListener("click", (event) => {
  const playlist = getCurrentPlaylist();
  if (!playlist) return;
  const favoriteButton = event.target.closest("[data-favorite-index]");
  if (favoriteButton) {
    toggleFavorite(playlist.id, playlist.tracks[Number(favoriteButton.dataset.favoriteIndex)]);
    return;
  }
  const row = event.target.closest("[data-track-index]");
  if (row) setCurrentTrack(playlist.id, Number(row.dataset.trackIndex));
});
elements.trackList.addEventListener("keydown", (event) => {
  if ((event.key === "Enter" || event.key === " ") && event.target.matches(".track-row")) {
    event.preventDefault();
    const playlist = getCurrentPlaylist();
    if (playlist) setCurrentTrack(playlist.id, Number(event.target.dataset.trackIndex));
  }
});
elements.searchResults.addEventListener("click", (event) => {
  const result = event.target.closest("[data-track-index]");
  if (result) setCurrentTrack(result.dataset.playlistId, Number(result.dataset.trackIndex));
});
elements.recentList.addEventListener("click", (event) => {
  const item = event.target.closest("[data-track-file]");
  if (!item) return;
  const playlist = state.playlists.find((candidate) => candidate.id === item.dataset.playlistId);
  const index = playlist ? playlist.tracks.findIndex((track) => track.file === item.dataset.trackFile) : -1;
  if (index >= 0) setCurrentTrack(playlist.id, index);
});
elements.favoriteButton.addEventListener("click", () => toggleFavorite(state.currentPlaylistId, getCurrentTrack()));

elements.searchInput.addEventListener("input", () => renderSearchResults(elements.searchInput.value));
document.querySelector("[data-focus-search]").addEventListener("click", () => elements.searchInput.focus());
document.querySelector('[data-view="home"]').addEventListener("click", () => {
  elements.searchInput.value = "";
  renderSearchResults("");
});
document.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    elements.searchInput.focus();
  }
  if (event.key === "Escape") {
    elements.sidebar.classList.remove("is-open");
    document.querySelector("#sidebar-scrim").classList.remove("is-visible");
  }
});

elements.seekbar.addEventListener("pointerdown", (event) => {
  state.isSeeking = true;
  elements.seekbar.setPointerCapture(event.pointerId);
  seekFromPointer(event);
});
elements.seekbar.addEventListener("pointermove", (event) => {
  if (state.isSeeking) seekFromPointer(event);
});
elements.seekbar.addEventListener("pointerup", () => {
  state.isSeeking = false;
});
elements.seekbar.addEventListener("pointercancel", () => {
  state.isSeeking = false;
});
elements.seekbar.addEventListener("keydown", (event) => {
  if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
  if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
    event.preventDefault();
    audio.currentTime = Math.min(audio.duration, Math.max(0, audio.currentTime + (event.key === "ArrowRight" ? 5 : -5)));
    updateTimeline();
  }
});

elements.volumeSlider.addEventListener("input", () => {
  setVolume(Number(elements.volumeSlider.value) / 100);
});
elements.muteButton.addEventListener("click", () => {
  if (audio.muted || audio.volume === 0) {
    const volume = Number(readPreference(preferences.volume, 0.65)) || 0.65;
    audio.muted = false;
    audio.volume = volume;
    elements.volumeSlider.value = String(Math.round(volume * 100));
    elements.muteButton.textContent = "◖";
    elements.muteButton.setAttribute("aria-label", "Mute");
  } else {
    audio.muted = true;
    elements.muteButton.textContent = "◌";
    elements.muteButton.setAttribute("aria-label", "Unmute");
  }
});
elements.shuffleButton.addEventListener("click", () => {
  state.shuffle = !state.shuffle;
  if (state.shuffle && getCurrentTrack()) {
    createShuffleQueue(state.currentPlaylistId, state.currentTrackIndex);
  } else {
    state.shufflePlaylistId = null;
    state.shuffleQueue = [];
    state.shufflePosition = -1;
  }
  savePreference(preferences.shuffle, state.shuffle);
  updateShuffleControl();
});
elements.repeatButton.addEventListener("click", () => {
  state.repeat = state.repeat === "off" ? "all" : state.repeat === "all" ? "one" : "off";
  savePreference(preferences.repeat, state.repeat);
  updateRepeatControls();
});

document.querySelector("#menu-button").addEventListener("click", () => {
  elements.sidebar.classList.add("is-open");
  document.querySelector("#sidebar-scrim").classList.add("is-visible");
});
document.querySelector("#sidebar-close").addEventListener("click", () => {
  elements.sidebar.classList.remove("is-open");
  document.querySelector("#sidebar-scrim").classList.remove("is-visible");
});
document.querySelector("#sidebar-scrim").addEventListener("click", () => {
  elements.sidebar.classList.remove("is-open");
  document.querySelector("#sidebar-scrim").classList.remove("is-visible");
});

const savedVolume = readPreference(preferences.volume, 0.65);
audio.volume = Number.isFinite(savedVolume) ? Math.min(1, Math.max(0, savedVolume)) : 0.65;
elements.volumeSlider.value = String(Math.round(audio.volume * 100));
updatePlayButton();
updateShuffleControl();
updateRepeatControls();
loadLibrary();
