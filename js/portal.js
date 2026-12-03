// ============================================================
// OrbisCatholicusWiki - Portal (index.html)
// ============================================================

document.addEventListener('DOMContentLoaded', function () {
    'use strict';

    var O = window.Orbis;
    var esc = O.esc;

    function $(id) { return document.getElementById(id); }

    // === Santo do Dia: data e tempo litúrgico calculados no navegador ===
    (function renderLiturgicalDay() {
        var card = $('saintCard');
        if (!card) return;
        var day = O.liturgicalDay(new Date());
        card.classList.remove('lit-lent', 'lit-advent', 'lit-ordinary', 'lit-feast', 'lit-martyr');
        card.classList.add(day.cssClass);
        $('litSeason').textContent = day.name;
        $('litDate').textContent = day.label;
    })();

    // === Estatísticas ===
    O.api.stats().then(function (s) {
        s = s || {};
        $('statArticles').textContent = O.fmtNumber(s.totalArticles);
        $('statCategories').textContent = O.fmtNumber(s.totalCategories);
        $('statUsers').textContent = O.fmtNumber(s.totalUsers);
        $('statViews').textContent = O.fmtCompact(s.totalViews);

        var pending = Number(s.pendingReviews || 0);
        $('pendingList').innerHTML = pending > 0
            ? '<li><span>' + O.plural(pending, 'versão aguardando revisão', 'versões aguardando revisão') + '</span>' +
              '<div class="article-meta"><span style="color: #ffc107;">● Pendente</span></div></li>'
            : O.emptyItem('Nenhum artigo aguardando revisão.');
    });

    // === Artigo em destaque + "Leia também" ===
    O.api.featured(4).then(function (items) {
        var box = $('featuredBody');
        if (!items.length) {
            box.innerHTML =
                '<div class="featured-text">' +
                    '<span class="seal"><i class="fas fa-star"></i> Artigo em destaque</span>' +
                    O.emptyBlock('Nenhum artigo em destaque no momento.') +
                '</div>';
            return;
        }

        var a = items[0];
        var others = items.slice(1);
        var href = O.links.article(a.slug);
        var meta = [];
        if (a.categoryName) meta.push('<span><i class="fas fa-folder"></i> ' + esc(a.categoryName) + '</span>');
        meta.push('<span><i class="far fa-eye"></i> ' + O.plural(a.views, 'visualização', 'visualizações') + '</span>');
        meta.push('<span>Publicado em ' + esc(O.fmtDate(a.createdAt)) + '</span>');

        box.innerHTML =
            '<div class="featured-image">' +
                '<img src="' + esc(a.featuredImageUrl || 'img/placeholder-sacra.svg') + '" alt="' + esc(a.title) + '" loading="lazy">' +
            '</div>' +
            '<div class="featured-text">' +
                '<span class="seal"><i class="fas fa-star"></i> Artigo em destaque</span>' +
                '<h4><a href="' + esc(href) + '">' + esc(a.title) + '</a></h4>' +
                '<div class="card-meta">' + meta.join('<span class="dot">•</span>') + '</div>' +
                (a.summary ? '<p>' + esc(a.summary) + '</p>' : '') +
                '<a href="' + esc(href) + '" class="read-more">Continuar lendo →</a>' +
                (others.length
                    ? '<div class="read-also"><div class="read-also-title">Leia também</div><ul>' +
                        others.map(function (o) {
                            return '<li><a href="' + esc(O.links.article(o.slug)) + '">' + esc(o.title) + '</a></li>';
                        }).join('') +
                      '</ul></div>'
                    : '') +
            '</div>';
    });

    // === Artigos recentes ===
    O.api.recent(5).then(function (items) {
        $('recentList').innerHTML = items.length
            ? items.map(function (a) {
                return '<li><a href="' + esc(O.links.article(a.slug)) + '">' + esc(a.title) + '</a>' +
                    '<div class="article-meta">Autor: ' + esc(a.authorName) + ' · ' + esc(O.timeAgo(a.createdAt)) + '</div></li>';
            }).join('')
            : O.emptyItem('Nenhum artigo publicado ainda.');
    });

    // === Mais lidos ===
    O.api.popular(5).then(function (items) {
        $('popularList').innerHTML = items.length
            ? items.map(function (a) {
                return '<li><a href="' + esc(O.links.article(a.slug)) + '">' + esc(a.title) + '</a>' +
                    '<div class="article-meta">' + O.plural(a.views, 'visualização', 'visualizações') + '</div></li>';
            }).join('')
            : O.emptyItem('Nenhum artigo lido ainda.');
    });

    // === Categorias (grade + barra lateral) ===
    O.api.categories().then(function (cats) {
        $('categoriesGrid').innerHTML = cats.length
            ? cats.map(function (c) {
                return '<a href="' + esc(O.links.category(c.slug)) + '" class="category-card">' +
                    '<i class="' + esc(O.iconClass(c.iconClass)) + '"></i>' +
                    '<h4>' + esc(c.name) + '</h4>' +
                    '<p>' + O.plural(c.articleCount, 'artigo', 'artigos') + '</p></a>';
            }).join('')
            : O.emptyBlock('Nenhuma categoria cadastrada.');

        O.renderSidebarCategories($('sidebarCategories'), cats);
    });
});
