export interface Track {
  /** 全局唯一：`平台:歌曲ID` */
  id: string
  title: string
  artists: string[]
  album?: string
  /** 秒 */
  duration?: number
  /** 封面地址（可能是 blob: 地址），拿到之前为空 */
  cover?: string
  /** 大图封面，播放页用；没有就用 cover */
  coverLarge?: string
  platform?: string
  /** 搜到这首歌时用的关键词，结果过期后靠它重新找回 */
  q?: string
}

export interface Platform {
  id: string
  name: string
}

export interface SearchPage {
  tracks: Track[]
  page: number
  pages: number
}

export interface LyricLine {
  /** 秒 */
  t: number
  text: string
}

export interface Loaded {
  url: string
  /** 加载后才知道的信息（封面、时长等），会合并回曲目 */
  patch?: Partial<Track>
}

/** 音源接口：换 Bot 或换后端只需要再实现一份 */
export interface MusicSource {
  readonly name: string
  /** 可选的搜索平台；第一个是默认 */
  readonly platforms: Platform[]
  search(query: string, page?: number, platform?: string): Promise<SearchPage>
  load(track: Track, onProgress?: (ratio: number) => void): Promise<Loaded>
  lyrics(track: Track): Promise<LyricLine[] | null>
  /** 取到整首的文件，用来保存到设备 */
  download(track: Track, onProgress?: (ratio: number) => void): Promise<Blob>
}

export const artistText = (t: Track) => t.artists.join(' / ')
