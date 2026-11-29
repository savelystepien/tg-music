import type { MusicSource } from '../lib/types'
import { mockSource } from './mock'

let current: MusicSource = mockSource
export const getSource = () => current
export const setSource = (s: MusicSource) => { current = s }
