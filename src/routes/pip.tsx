import { createFileRoute } from '@tanstack/react-router'
import { PipMaker } from '../components/pip-maker'

export const Route = createFileRoute('/pip')({
  component: PipMaker,
})
