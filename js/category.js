// ============================================================
// OrbisCatholicusWiki - Categorias (category.html)
//   category.html            -> todas as categorias, cada uma com seus artigos mais recentes
//   category.html?slug=x     -> uma categoria, com a lista paginada de artigos
// ============================================================

document.addEventListener('DOMContentLoaded', function () {
    'use strict';

    var O = window.Orbis;
    var esc = O.esc;
    var PREVIEW_SIZE = 5;   // artigos por categoria na visão geral
    var PAGE_SIZE = 20;     // artigos por página na visão de uma categoria

    function $(id) { return document.getElementById(id); }

    var slug = O.param('slug');
    var page = Math.max(parseInt(O.param('page'), 10) || 1, 1);

    function articleItem(a, withMeta) {
        var html = '<li><a href="' + esc(O.links.article(a.slug)) + '">' + esc(a.title) + '</a>';
        if (withMeta) {
            html += '<div class="article-meta">Autor: ' + esc(a.authorName) + ' · ' + esc(O.fmtDate(a.createdAt)) +
                ' · ' + O.plural(a.views, 'visualização', 'visualizações') + '</div>';
        }
        return html + '</li>';
    }

    function articlesList(items, withMeta) {
        return '<ul class="article-list">' +
            (items && items.length
                ? items.map(function (a) { return articleItem(a, withMeta); }).join('')
                : O.emptyItem('Nenhum artigo nesta categoria ainda.')) +
            '</ul>';
    }

    function subcategoriesList(subs) {
        return '<ul class="article-list">' + subs.map(function (s) {
            return '<li><a href="' + esc(O.links.category(s.slug)) + '">' + esc(s.name) + '</a> ' +
                '<span class="article-meta">' + O.plural(s.articleCount, 'artigo', 'artigos') + '</span></li>';
        }).join('') + '</ul>';
    }

    function subHeading(text) {
        return '<h4 style="font-size: 0.85rem; color: var(--primary); margin-bottom: 6px;">' + esc(text) + '</h4>';
    }

    function countLabel(n) {
        return '<span style="margin-left: auto; font-size: 0.78rem; color: var(--text-muted);">' +
            O.plural(n, 'artigo', 'artigos') + '</span>';
    }

    function description(text) {
        return text
            ? '<p style="margin-bottom: 12px; color: var(--text-secondary); font-size: 0.88rem;">' + esc(text) + '</p>'
            : '';
    }

    // ---------- Visão geral: todas as categorias ----------
    function renderOverview(categories) {
        O.renderSidebarCategories($('sidebarCategories'), categories, { anchors: true });
        var body = $('categoryBody');

        if (!categories.length) {
            body.innerHTML = O.emptyBlock('Nenhuma categoria cadastrada.');
            return;
        }

        // Monta os blocos já com o cabeçalho; os artigos de cada um chegam em seguida.
        body.innerHTML = categories.map(function (c) {
            return '<div class="section-box" style="margin-bottom: 24px;" id="' + esc(c.slug) + '">' +
                '<div class="section-box-header">' +
                    '<i class="' + esc(O.iconClass(c.iconClass)) + '"></i>' +
                    '<h3><a href="' + esc(O.links.category(c.slug)) + '" style="color: inherit;">' + esc(c.name) + '</a></h3>' +
                    countLabel(c.articleCount) +
                '</div>' +
                '<div class="section-box-body">' + description(c.description) +
                    '<div data-category-content></div>' +
                '</div>' +
            '</div>';
        }).join('');

        categories.forEach(function (c) {
            O.api.category(c.slug, 1, PREVIEW_SIZE).then(function (data) {
                var box = document.getElementById(c.slug);
                if (!box) return;
                var target = box.querySelector('[data-category-content]');
                var items = data && data.articles ? data.articles.items : [];
                var subs = data && data.category ? data.category.subCategories || [] : [];

                if (subs.length) {
                    target.innerHTML =
                        '<div class="section-grid" style="margin-bottom: 0;">' +
                            '<div>' + subHeading('Artigos Recentes') + articlesList(items, false) + '</div>' +
                            '<div>' + subHeading('Subcategorias') + subcategoriesList(subs) + '</div>' +
                        '</div>';
                } else {
                    target.innerHTML = articlesList(items, false);
                }

                if (data && data.articles && data.articles.totalCount > items.length) {
                    target.insertAdjacentHTML('beforeend',
                        '<a href="' + esc(O.links.category(c.slug)) + '" class="read-more" style="display: inline-block; margin-top: 8px;">' +
                        'Ver todos os ' + O.fmtNumber(data.articles.totalCount) + ' artigos →</a>');
                }
            });
        });
    }

    // ---------- Uma categoria ----------
    function pagination(current, totalPages) {
        if (totalPages <= 1) return '';
        function link(p, text) {
            return '<a href="category.html?slug=' + encodeURIComponent(slug) + (p > 1 ? '&page=' + p : '') + '">' + text + '</a>';
        }
        var html = '';
        if (current > 1) html += link(current - 1, '← Anterior');
        var start = Math.max(1, current - 2);
        var end = Math.min(totalPages, start + 4);
        start = Math.max(1, end - 4);
        for (var p = start; p <= end; p++) {
            html += p === current ? '<span class="current">' + p + '</span>' : link(p, String(p));
        }
        if (current < totalPages) html += link(current + 1, 'Próxima →');
        return '<div class="pagination">' + html + '</div>';
    }

    function renderNotFound() {
        document.title = 'Categoria não encontrada — Orbis Catholicus Wiki';
        $('breadcrumbs').innerHTML = '<a href="index.html">Início</a> <span>›</span> <a href="category.html">Categorias</a> <span>›</span> Não encontrada';
        $('categoryTitle').innerHTML = '<i class="fas fa-folder-open" style="color: var(--gold-dark);"></i> Categoria não encontrada';
        $('categoryIntro').textContent = 'A categoria solicitada não existe. Veja todas as categorias disponíveis.';
        $('categoryBody').innerHTML = '';
    }

    function renderSingle(data) {
        var c = data.category;
        var paged = data.articles || { items: [], totalCount: 0, totalPages: 0 };
        var icon = O.iconClass(c.iconClass, 'fas fa-folder-open');

        document.title = c.name + ' — Orbis Catholicus Wiki';
        $('breadcrumbs').innerHTML = '<a href="index.html">Início</a> <span>›</span> ' +
            '<a href="category.html">Categorias</a> <span>›</span> ' + esc(c.name);
        $('categoryTitle').innerHTML = '<i class="' + esc(icon) + '" style="color: var(--gold-dark);"></i> ' + esc(c.name);
        $('categoryIntro').textContent = c.description || '';

        var html =
            '<div class="section-box" style="margin-bottom: 24px;">' +
                '<div class="section-box-header">' +
                    '<i class="fas fa-file-lines"></i><h3>Artigos</h3>' + countLabel(paged.totalCount) +
                '</div>' +
                '<div class="section-box-body">' + articlesList(paged.items, true) +
                    pagination(paged.page || page, paged.totalPages || 0) +
                '</div>' +
            '</div>';

        var subs = c.subCategories || [];
        if (subs.length) {
            html +=
                '<div class="section-box" style="margin-bottom: 24px;">' +
                    '<div class="section-box-header"><i class="fas fa-folder-tree"></i><h3>Subcategorias</h3></div>' +
                    '<div class="section-box-body">' + subcategoriesList(subs) + '</div>' +
                '</div>';
        }
        $('categoryBody').innerHTML = html;
    }

    if (!slug) {
        O.api.categories().then(renderOverview);
        return;
    }

    O.api.categories().then(function (categories) {
        O.renderSidebarCategories($('sidebarCategories'), categories, { activeSlug: slug });
    });
    O.api.category(slug, page, PAGE_SIZE).then(function (data) {
        if (!data || !data.category) renderNotFound();
        else renderSingle(data);
    });
});
