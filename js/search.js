// ============================================================
// OrbisCatholicusWiki - Pesquisa (search.html?q=termo&page=n)
// ============================================================

document.addEventListener('DOMContentLoaded', function () {
    'use strict';

    var O = window.Orbis;
    var esc = O.esc;
    var PAGE_SIZE = 10;

    function $(id) { return document.getElementById(id); }

    var q = (O.param('q') || '').trim();
    var page = Math.max(parseInt(O.param('page'), 10) || 1, 1);

    $('searchInput').value = q;
    O.syncHeaderSearch(q);

    O.api.categories().then(function (cats) {
        O.renderSidebarCategories($('sidebarCategories'), cats);
    });

    // Destaca o termo no trecho (sem diferenciar maiúsculas nem acentos)
    function highlight(text, term) {
        var safe = esc(text);
        if (!term) return safe;
        var fold = function (s) { return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); };
        var hay = fold(text);
        var needle = fold(term);
        if (!needle || hay.length !== text.length) {
            // Normalização mudou o tamanho do texto: destaca só a ocorrência exata
            return safe.replace(new RegExp(esc(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '<em>$&</em>');
        }
        var out = '', last = 0, idx;
        while ((idx = hay.indexOf(needle, last)) !== -1) {
            out += esc(text.slice(last, idx)) + '<em>' + esc(text.slice(idx, idx + needle.length)) + '</em>';
            last = idx + needle.length;
        }
        return out + esc(text.slice(last));
    }

    function resultItem(a) {
        var info = [O.plural(a.views, 'visualização', 'visualizações')];
        if (a.reviewStatusName) info.push(esc(a.reviewStatusName));
        return '<div class="search-result-item">' +
            '<h3><a href="' + esc(O.links.article(a.slug)) + '">' + highlight(a.title, q) + '</a></h3>' +
            '<div class="result-url">orbiscatholicus.wiki/artigo/' + esc(a.slug) + '</div>' +
            (a.summary ? '<p class="result-snippet">' + highlight(a.summary, q) + '</p>' : '') +
            '<div style="margin-top: 6px;">' +
                (a.categoryName ? '<span class="badge badge-category" style="font-size: 0.72rem;">' + esc(a.categoryName) + '</span>' : '') +
                '<span style="font-size: 0.75rem; color: var(--text-muted); margin-left: 8px;">' + info.join(' · ') + '</span>' +
            '</div>' +
        '</div>';
    }

    function pagination(current, totalPages) {
        if (totalPages <= 1) return '';
        var html = '';
        if (current > 1) html += '<a href="' + esc(O.links.search(q, current - 1)) + '">← Anterior</a>';
        var start = Math.max(1, current - 2);
        var end = Math.min(totalPages, start + 4);
        start = Math.max(1, end - 4);
        for (var p = start; p <= end; p++) {
            html += p === current
                ? '<span class="current">' + p + '</span>'
                : '<a href="' + esc(O.links.search(q, p)) + '">' + p + '</a>';
        }
        if (current < totalPages) html += '<a href="' + esc(O.links.search(q, current + 1)) + '">Próxima →</a>';
        return '<div class="pagination">' + html + '</div>';
    }

    if (!q) {
        $('searchSummary').textContent = 'Digite um termo para pesquisar nos artigos da enciclopédia.';
        $('searchResults').innerHTML = '';
        return;
    }

    document.title = q + ' — Pesquisa — Orbis Catholicus Wiki';
    var started = performance.now();

    O.api.search(q, page, PAGE_SIZE).then(function (r) {
        var seconds = ((performance.now() - started) / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
        var items = r ? r.items || [] : [];
        var total = r ? r.totalCount || 0 : 0;

        $('searchSummary').innerHTML = 'Exibindo resultados para: <strong>"' + esc(q) + '"</strong> — ' +
            O.plural(total, 'artigo encontrado', 'artigos encontrados') + ' (' + seconds + ' segundos)';

        $('searchResults').innerHTML = items.length
            ? items.map(resultItem).join('') + pagination(page, Math.ceil(total / PAGE_SIZE))
            : O.emptyBlock('Nenhum artigo encontrado para este termo.');
    });
});
