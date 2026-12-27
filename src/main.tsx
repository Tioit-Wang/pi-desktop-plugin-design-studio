import { createRoot } from 'react-dom/client'
import { StudioController } from './workspace/controller'
import { connect } from './workspace/session'
import { Studio } from './workspace/shell'

const controller = new StudioController()
createRoot(document.getElementById('root')!).render(<Studio controller={controller} />)
void controller
  .init()
  .then(() => connect(controller))
  .catch(controller.fail)
