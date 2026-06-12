/* =============================================
   search.js — 검색 기능
   돋보기로 창고를 뒤지는 것처럼
   제목 + 본문에서 키워드를 찾아줍니다!
   ============================================= */

const Search = (() => {
  /* ── 디바운스 타이머 ── */
  let _searchTimer = null;
  let _currentQuery = '';

  /* ── 초기화 ── */
  function init() {
    const searchInput = document.getElementById('search-input');
    const searchClear = document.getElementById('search-clear');

    if (!searchInput) return;

    /* 검색 입력 — 300ms 디바운스 */
    searchInput.addEventListener('input', (e) => {
      const query = e.target.value;
      _currentQuery = query;

      /* 클리어 버튼 표시/숨김 */
      if (searchClear) {
        searchClear.classList.toggle('hidden', !query);
      }

      if (_searchTimer) clearTimeout(_searchTimer);
      _searchTimer = setTimeout(() => {
        _performSearch(query);
      }, 300);
    });

    /* 검색 초기화 버튼 */
    searchClear?.addEventListener('click', () => {
      searchInput.value = '';
      _currentQuery = '';
      searchClear.classList.add('hidden');
      _performSearch('');
      searchInput.focus();
    });

    /* ESC 키로 검색 초기화 */
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        searchInput.value = '';
        _currentQuery = '';
        if (searchClear) searchClear.classList.add('hidden');
        _performSearch('');
        searchInput.blur();
      }
    });
  }

  /* ── 검색 실행 & 결과 이벤트 발행 ── */
  function _performSearch(query) {
    const results = NoteStore.search(query);

    /* 검색 결과를 커스텀 이벤트로 알려줌 */
    window.dispatchEvent(new CustomEvent('search-results', {
      detail: { query, results }
    }));
  }

  /* ── 텍스트에서 검색어 하이라이팅 ── */
  function highlightText(text, query) {
    if (!query || !query.trim()) return text;

    /* HTML 태그는 건드리지 않고 텍스트만 하이라이트 */
    const q = _escapeRegExp(query.trim());
    const regex = new RegExp(`(${q})`, 'gi');
    return text.replace(regex, '<mark class="search-highlight">$1</mark>');
  }

  /* ── 정규식 특수문자 이스케이프 ── */
  function _escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /* ── 현재 검색어 반환 ── */
  function getCurrentQuery() {
    return _currentQuery;
  }

  /* ── 공개 API ── */
  return {
    init,
    highlightText,
    getCurrentQuery
  };
})();
