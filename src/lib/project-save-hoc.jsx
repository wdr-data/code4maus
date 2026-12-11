import { connect } from 'react-redux'
import { withRouter } from 'react-router-dom'
import React from 'react'
import PropTypes from 'prop-types'
import {
  serializeSounds,
  serializeCostumes,
} from 'scratch-vm/src/serialization/serialize-assets'
import { setProjectName, setProjectId } from '../reducers/project'
import { setProjectUnchanged } from '../reducers/project-changed'
import { history } from './app-state-hoc.jsx'
import { projectUrl } from './routing'

const contentTypes = {
  jpg: 'image/jpeg',
  json: 'application/json',
  mp3: 'audio/mp3',
  png: 'image/png',
  svg: 'image/svg+xml',
  wav: 'audio/wav',
}
const getContentType = (filename) => {
  const parts = filename.split('.')
  const ext = parts[parts.length - 1]
  if (ext in contentTypes) {
    return contentTypes[ext]
  }
  return 'text/plain'
}

const ProjectSaveHOC = (WrappedComponent) => {
  class ProjectSaveComponent extends React.Component {
    constructor(props) {
      super(props)

      this.state = {
        nameInput: props.projectName,
        error: '',
        isSaving: false,
      }
      this.isSaving = false
      this.requestCancelSave = false
      // Incremented on every navigation; a save only updates the editor if
      // no navigation happened while it ran
      this.navGeneration = 0

      this.saveProject = this.saveProject.bind(this)
      this.saveAssets = this.saveAssets.bind(this)
      this.saveMeta = this.saveMeta.bind(this)
      this.handleProjectNameChange = this.handleProjectNameChange.bind(this)
      this.cancelSave = this.cancelSave.bind(this)
    }
    componentDidMount() {
      this.unlistenHistory = history.listen(() => {
        this.navGeneration++
      })
    }
    componentWillUnmount() {
      // The router can unmount us before our history listener runs
      this.navGeneration++
      this.unlistenHistory()
    }
    componentDidUpdate(prevProps) {
      if (prevProps.projectName !== this.props.projectName) {
        this.setState({ nameInput: this.props.projectName })
      }
    }
    handleProjectNameChange(nameInput) {
      this.setState({ nameInput })
    }
    async saveProject() {
      if (this.isSaving) {
        return
      }

      this.setError('')

      if (!this.state.nameInput) {
        return this.setError(
          'Du hast vergessen, dem Spiel einen Namen zu geben.'
        )
      }

      this.isSaving = true // used to immediately block multiple clicks
      this.setState({ isSaving: true }) // component state (async) used to reflect state on button

      // Snapshot before the first await, so navigating during the asset
      // uploads can't change what is saved or where
      const request = this.buildSaveRequest()
      let errPromise
      try {
        await this.saveAssets()
        await this.saveMeta(request)
      } catch (e) {
        if (!this.requestCancelSave) {
          console.warn("error in saving:", e)
          errPromise = this.setError('Das hat leider nicht geklappt')
        } else {
          errPromise = Promise.reject()
        }
      } finally {
        if (this.requestCancelSave) {
          this.requestCancelSave = false
        }
        this.isSaving = false
        this.setState({ isSaving: false })
      }
      return errPromise
    }

    saveAssets() {
      const costumeAssets = serializeCostumes(this.props.vm.runtime)
      const soundAssets = serializeSounds(this.props.vm.runtime)
      return Promise.all(
        []
          .concat(costumeAssets)
          .concat(soundAssets)
          .map(async (asset) => {
            const res = await fetch('/api/prepareAssetUpload', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                filename: asset.fileName,
              }),
            })
            
            if (!res.ok && res.status !== 409) {
              console.warn("save assets error response", res)
              throw new Error(`uploading an asset failed: ${asset.fileName}`)
            }

            const body = await res.json()
            if (body.exists) {
              return
            }

            const saveRes = await fetch(body.uploadUrl, {
              method: 'PUT',
              headers: {
                'Content-Type': getContentType(asset.fileName),
              },
              body: asset.fileContent,
            })
            if (!saveRes.ok) {
              throw new Error('HTTP Request failed')
            }
          })
      )
    }
    buildSaveRequest() {
      const { routeProject, projectId, eduGameId, eduSlide } = this.props
      const payload = {
        data: this.props.vm.toJSON(),
        name: this.state.nameInput,
        userId: this.props.userId,
      }
      // An upload resets the Redux id, so the next save creates a new project
      // instead of overwriting the one in the URL
      if (routeProject && routeProject === projectId) {
        payload.id = routeProject
      }
      if (this.props.isEduGame && eduGameId) {
        payload.eduId = eduGameId
        payload.eduSlide = eduSlide
      }
      return { payload, navGeneration: this.navGeneration }
    }
    async saveMeta({ payload, navGeneration }) {
      if (this.requestCancelSave) {
        return
      }

      const res = await fetch('/api/saveProject', {
        method: 'POST',
        headers: {
          Accept: 'application/json, text/plain, */*',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      })
      let resObj = null
      try {
        resObj = await res.json()
      } catch (e) {
        throw new Error(`Saving failed: ${await res.text()}`)
      }
      if (!res.ok) {
        throw new Error(`Saving failed: ${resObj.error}`)
      }

      if (this.requestCancelSave || navGeneration !== this.navGeneration) {
        return
      }

      this.props.dispatch(setProjectUnchanged())
      this.props.dispatch(setProjectName(payload.name))
      if (payload.id !== resObj.id) {
        this.props.dispatch(setProjectId(resObj.id))
        history.push(projectUrl(resObj.id))
      }
    }
    cancelSave() {
      if (!this.isSaving) {
        return
      }
      this.requestCancelSave = true
      this.isSaving = false
      this.setState({ isSaving: false })
    }
    setError(text) {
      this.setState({ error: text })
      return Promise.reject(new Error(text)).catch(() => {})
    }
    render() {
      /* eslint-disable no-unused-vars */
      const {
        isEduGame,
        eduGameId,
        eduSlide,
        projectId,
        projectName,
        dispatch,
        vm,
        userId,
        routeProject,
        ...componentProps
      } = this.props
      /* eslint-enable */

      return (
        <WrappedComponent
          onProjectNameChange={this.handleProjectNameChange}
          projectName={this.state.nameInput}
          onSaveProject={this.saveProject}
          saveProjectError={this.state.error}
          isSaving={this.state.isSaving}
          cancelSave={this.cancelSave}
          {...componentProps}
        />
      )
    }
  }

  ProjectSaveComponent.propTypes = {
    isEduGame: PropTypes.bool,
    eduGameId: PropTypes.string,
    eduSlide: PropTypes.number,
    projectId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    projectName: PropTypes.string,
    userId: PropTypes.string,
    routeProject: PropTypes.string,
    vm: PropTypes.object,
    dispatch: PropTypes.func,
  }

  const mapStateToProps = (state, ownProps) => ({
    isEduGame: state.scratchGui.eduLayer.enabled,
    eduGameId: state.scratchGui.eduLayer.gameId,
    eduSlide: state.scratchGui.eduLayer.index,
    projectId: state.scratchGui.project.id,
    projectName: state.scratchGui.project.name,
    routeProject: ownProps.match.params.projectId || null,
    userId: state.scratchGui.project.userId,
    vm: state.scratchGui.vm,
  })

  return withRouter(connect(mapStateToProps)(ProjectSaveComponent))
}

export default ProjectSaveHOC
