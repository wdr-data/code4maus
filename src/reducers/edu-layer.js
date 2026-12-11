import { gamesKeyed } from '../lib/edu/'

const NEXT_SLIDE = 'scratch-gui/edu-layer/NEXT_SLIDE'
const PREVIOUS_SLIDE = 'scratch-gui/edu-layer/PREVIOUS_SLIDE'
const TOGGLE_FULLSCREEN = 'scratch-gui/edu-layer/TOGGLE_FULLSCREEN'
export const LOAD_GAME = 'scratch-gui/edu-layer/LOAD_GAME'

const initialState = {
  index: 0,
  isFullscreen: false,
  enabled: false,
  gameId: null,
}

export default function (state = initialState, action) {
  switch (action.type) {
    case NEXT_SLIDE: {
      if (!(state.gameId in gamesKeyed)) {
        return state
      }
      const spec = gamesKeyed[state.gameId]
      if (state.index >= spec.slides.length - 1) {
        return state
      }
      return {
        ...state,
        index: state.index + 1,
      }
    }
    case PREVIOUS_SLIDE:
      if (state.index <= 0) {
        return state
      }
      return {
        ...state,
        index: state.index - 1,
      }
    case TOGGLE_FULLSCREEN:
      return {
        ...state,
        isFullscreen: !state.isFullscreen,
      }
    case LOAD_GAME: {
      const spec = gamesKeyed[action.gameId]
      const index =
        spec && Number.isInteger(action.index)
          ? Math.min(Math.max(action.index, 0), spec.slides.length - 1)
          : 0
      return {
        ...state,
        index,
        enabled: action.gameId !== null,
        gameId: action.gameId,
      }
    }
    default:
      return state
  }
}

export function nextSlide() {
  return {
    type: NEXT_SLIDE,
  }
}

export function previousSlide() {
  return {
    type: PREVIOUS_SLIDE,
  }
}

export function toggleFullscreen() {
  return {
    type: TOGGLE_FULLSCREEN,
  }
}

export const eduLayerInitialState = initialState

export function loadGame(gameId, index = 0) {
  return {
    type: LOAD_GAME,
    gameId,
    index,
  }
}
