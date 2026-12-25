/// <reference types="vite/client" />

/** .env.local 에서 읽는 값 (src/map/core/config.ts) */
interface ImportMetaEnv {
  readonly VITE_GOOGLE_MAPS_API_KEY?: string;
  readonly VITE_GOOGLE_MAP_ID?: string;
  readonly VITE_KAKAO_MAP_KEY?: string;
  /** 배포용 채팅 웹소켓 주소 (src/lib/chatSocket.ts). 비어 있으면 지금 화면 주소를 씀 */
  readonly VITE_CHAT_WS_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
