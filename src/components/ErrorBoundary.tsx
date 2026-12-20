import { Component, ErrorInfo, ReactNode } from 'react';
import { logError, RETRY_MESSAGE } from '../api/error';

/** 화면을 그리다 코드 오류가 나면 하얀 화면 대신 다시 시도 안내를 보여 준다. 오류 내용은 console 에만 남긴다 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    logError('화면 그리기', error);
    logError('오류가 난 화면 위치', info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="error-screen" role="alert">
        <p>{RETRY_MESSAGE}</p>
        <button type="button" className="btn-primary" onClick={() => window.location.reload()}>
          다시 시도
        </button>
        {/* 같은 화면에서 계속 오류가 나면 빠져나갈 수 있게 저장된 화면 기록을 지우고 처음부터 연다 */}
        <button
          type="button"
          className="link-button"
          onClick={() => {
            try {
              sessionStorage.removeItem('yeobaek.navStack');
            } catch {
              /* 저장소를 쓸 수 없는 환경 */
            }
            window.location.href = '/';
          }}
        >
          처음 화면으로
        </button>
      </div>
    );
  }
}
