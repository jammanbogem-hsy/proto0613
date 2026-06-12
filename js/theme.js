/* =============================================
   theme.js — 다크/라이트 모드 토글
   전등 스위치 같은 역할!
   ============================================= */

const Theme = (() => {
  const STORAGE_KEY = 'md3-notes-theme';

  /* ── 초기화: 저장된 테마 or 시스템 설정 적용 ── */
  function init() {
    const saved = localStorage.getItem(STORAGE_KEY);

    if (saved) {
      /* 사용자가 이전에 선택한 테마가 있으면 그걸 적용 */
      _applyTheme(saved);
    } else {
      /* 없으면 시스템 설정 따라가기 */
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      _applyTheme(prefersDark ? 'dark' : 'light');
    }

    /* 시스템 테마 변경 감지 */
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
      /* 사용자가 수동 설정하지 않았을 때만 시스템 따라가기 */
      if (!localStorage.getItem(STORAGE_KEY)) {
        _applyTheme(e.matches ? 'dark' : 'light');
      }
    });

    /* 토글 버튼 이벤트 */
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('#theme-toggle');
      if (btn) toggle(e);
    });
  }

  /* ── 테마 적용 ── */
  function _applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    _updateToggleIcon(theme);
  }

  /* ── 토글 아이콘 업데이트 ── */
  function _updateToggleIcon(theme) {
    const icon = document.querySelector('#theme-toggle .material-symbols-outlined');
    if (icon) {
      icon.textContent = theme === 'dark' ? 'light_mode' : 'dark_mode';
    }
  }

  /* ── 테마 토글 (View Transitions 연동) ── */
  function toggle(e) {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';

    /* 브라우저가 View Transitions API를 지원하고, 버전 2(프리미엄)일 때만 작동 */
    if (e && document.startViewTransition && window.APP_VERSION !== 1) {
      const x = e.clientX || window.innerWidth / 2;
      const y = e.clientY || window.innerHeight / 2;
      
      /* 클릭 위치 좌표를 CSS 변수로 전달 */
      document.documentElement.style.setProperty('--reveal-x', `${x}px`);
      document.documentElement.style.setProperty('--reveal-y', `${y}px`);

      document.startViewTransition(() => {
        _applyTheme(next);
        localStorage.setItem(STORAGE_KEY, next);
      });
    } else {
      /* 지원 안 하거나 버전 1(기본)일 때 폴백 */
      _applyTheme(next);
      localStorage.setItem(STORAGE_KEY, next);
    }
  }

  /* ── 현재 테마 반환 ── */
  function getCurrent() {
    return document.documentElement.getAttribute('data-theme') || 'light';
  }

  /* ── 공개 API ── */
  return {
    init,
    toggle,
    getCurrent
  };
})();
