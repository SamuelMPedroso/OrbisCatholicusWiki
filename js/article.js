// ============================================================
// OrbisCatholicusWiki - Artigo (article.html?slug=x)
// ============================================================

document.addEventListener('DOMContentLoaded', function () {
    'use strict';

    var O = window.Orbis;
    var esc = O.esc;

    function $(id) { return document.getElementById(id); }

    var slug = O.param('slug');

    function setMetaDescription(text) {
        var meta = document.querySelector('meta[name="description"]');
        if (meta && text) meta.setAttribute('content', text);
    }

    function renderNotFound() {
        document.title = 'Artigo não encontrado — Orbis Catholicus Wiki';
        $('breadcrumbs').innerHTML = '<a href="index.html">Início</a> <span>›</span> Artigo não encontrado';
        $('articleTitle').textContent = 'Artigo não encontrado';
        $('articleMeta').innerHTML = '';
        $('articleBody').innerHTML = O.emptyBlock(slug
            ? 'Não existe nenhum artigo com este endereço.'
            : 'Nenhum artigo foi informado.') +
            '<p><a href="index.html" class="read-more">← Voltar ao Portal</a></p>';
        $('articleSections').innerHTML = O.emptyItem('Sem seções.');
    }

    // Garante id único em cada h2/h3 do conteúdo e devolve a árvore do índice.
    function buildOutline(container) {
        var used = { 'referencias': true, 'ver-tambem': true };  // ids reservados às seções fixas
        var outline = [];
        container.querySelectorAll('h2, h3').forEach(function (h) {
            var base = h.id || O.slugify(h.textContent) || 'secao';
            var id = base, n = 2;
            while (used[id] || (document.getElementById(id) && document.getElementById(id) !== h)) id = base + '-' + n++;
            used[id] = true;
            h.id = id;
            var entry = { id: id, text: h.textContent.trim(), children: [] };
            if (h.tagName === 'H3' && outline.length) outline[outline.length - 1].children.push(entry);
            else outline.push(entry);
        });
        return outline;
    }

    function tocHtml(outline) {
        function list(items) {
            return '<ol>' + items.map(function (i) {
                return '<li><a href="#' + esc(i.id) + '">' + esc(i.text) + '</a>' +
                    (i.children.length ? list(i.children) : '') + '</li>';
            }).join('') + '</ol>';
        }
        return '<div class="toc"><div class="toc-title">Índice</div>' + list(outline) + '</div>';
    }

    function infoboxHtml(a) {
        var rows = [];
        if (a.categoryName) {
            rows.push(['Categoria', a.categorySlug
                ? '<a href="' + esc(O.links.category(a.categorySlug)) + '">' + esc(a.categoryName) + '</a>'
                : esc(a.categoryName)]);
        }
        rows.push(['Autor', esc(a.authorName)]);
        rows.push(['Publicado', esc(O.fmtDate(a.createdAt))]);
        if (a.updatedAt) rows.push(['Atualizado', esc(O.fmtDate(a.updatedAt))]);
        if (a.versionNumber) rows.push(['Versão', esc(a.versionNumber)]);
        rows.push(['Visualizações', O.fmtNumber(a.views)]);

        var html = '<div class="infobox"><div class="infobox-title">' + esc(a.title) + '</div>';
        if (a.featuredImageUrl) {
            html += '<div class="infobox-image"><img src="' + esc(a.featuredImageUrl) + '" alt="' + esc(a.title) + '"></div>';
        }
        html += '<table>' + rows.map(function (r) {
            return '<tr><th>' + r[0] + '</th><td>' + r[1] + '</td></tr>';
        }).join('') + '</table>';

        var tags = a.tags || [];
        if (tags.length) {
            html += '<div class="infobox-section-header">Temas principais</div>' +
                '<table><tr><td colspan="2" style="font-size: 0.82rem;">' +
                tags.map(esc).join(' · ') + '</td></tr></table>';
        }
        return html + '</div>';
    }

    function referencesHtml(refs) {
        if (!refs || !refs.length) return '';
        return '<div class="references" id="referencias"><h2>Referências</h2><ol>' +
            refs.map(function (r) {
                var text = esc(r.referenceText);
                var url = r.referenceUrl && /^https?:\/\//i.test(r.referenceUrl) ? r.referenceUrl : null;
                return '<li>' + text +
                    (url ? ' <a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer"><i class="fas fa-arrow-up-right-from-square"></i></a>' : '') +
                    '</li>';
            }).join('') + '</ol></div>';
    }

    function relatedHtml(related) {
        if (!related || !related.length) return '';
        return '<div class="references" id="ver-tambem"><h2>Ver Também</h2>' +
            '<ul style="list-style: none; padding: 0; column-count: 2;">' +
            related.map(function (r) {
                return '<li style="padding: 3px 0;">→ <a href="' + esc(O.links.article(r.slug)) + '">' + esc(r.title) + '</a></li>';
            }).join('') + '</ul></div>';
    }

    function render(a) {
        document.title = a.title + ' — Orbis Catholicus Wiki';
        setMetaDescription(a.summary);

        // Breadcrumbs
        $('breadcrumbs').innerHTML = '<a href="index.html">Início</a> <span>›</span> ' +
            (a.categoryName && a.categorySlug
                ? '<a href="' + esc(O.links.category(a.categorySlug)) + '">' + esc(a.categoryName) + '</a> <span>›</span> '
                : '') +
            esc(a.title);

        // Cabeçalho
        $('articleTitle').textContent = a.title;
        var meta = [
            '<span><i class="fas fa-user"></i> ' + esc(a.authorName) + '</span>',
            '<span><i class="fas fa-calendar"></i> ' + esc(O.fmtDate(a.updatedAt || a.createdAt)) + '</span>',
            '<span><i class="fas fa-eye"></i> ' + O.plural(a.views, 'visualização', 'visualizações') + '</span>'
        ];
        if (a.versionNumber) meta.push('<span><i class="fas fa-code-branch"></i> Versão ' + esc(a.versionNumber) + '</span>');
        if (a.categoryName) {
            meta.push('<span class="badge badge-category"><i class="' + esc(O.iconClass(a.categoryIcon)) + '"></i> ' +
                esc(a.categoryName) + '</span>');
        }
        meta.push(O.statusBadge(a.reviewStatusName, a.reviewStatusColor));
        $('articleMeta').innerHTML = meta.join('');

        // Corpo: o conteúdo é montado num contêiner à parte para gerar ids e índice antes de entrar na página
        var content = document.createElement('div');
        content.innerHTML = O.sanitizeHtml(a.contentHtml);
        var hasContent = content.textContent.trim().length > 0 || content.querySelector('img');
        var outline = hasContent ? buildOutline(content) : [];

        var body = $('articleBody');
        body.innerHTML = infoboxHtml(a) + (outline.length >= 2 ? tocHtml(outline) : '');

        if (hasContent) {
            while (content.firstChild) body.appendChild(content.firstChild);
        } else if (a.summary) {
            body.insertAdjacentHTML('beforeend', '<p>' + esc(a.summary) + '</p>');
        } else {
            body.insertAdjacentHTML('beforeend', O.emptyBlock('Este artigo ainda não tem conteúdo.'));
        }

        var tags = a.tags || [];
        if (tags.length) {
            body.insertAdjacentHTML('beforeend', '<div class="tags-area"><strong>Tags:</strong> ' +
                tags.map(function (t) {
                    return '<a href="' + esc(O.links.search(t)) + '" class="tag">' + esc(t) + '</a>';
                }).join(' ') + '</div>');
        }
        body.insertAdjacentHTML('beforeend', referencesHtml(a.references) + relatedHtml(a.relatedArticles));

        // Barra lateral "Neste Artigo"
        var sections = outline.map(function (o) { return { id: o.id, text: o.text }; });
        if (a.references && a.references.length) sections.push({ id: 'referencias', text: 'Referências' });
        if (a.relatedArticles && a.relatedArticles.length) sections.push({ id: 'ver-tambem', text: 'Ver Também' });
        $('articleSections').innerHTML = sections.length
            ? sections.map(function (s) {
                return '<li><a href="#' + esc(s.id) + '"><i class="fas fa-angle-right"></i> ' + esc(s.text) + '</a></li>';
            }).join('')
            : O.emptyItem('Sem seções.');

        // Link permanente aponta para a própria página
        var permalink = $('permalink');
        if (permalink) permalink.href = O.links.article(a.slug);

        // Rola até a âncora pedida na URL, agora que ela existe
        if (window.location.hash) {
            var target = null;
            try { target = document.querySelector(window.location.hash); } catch (e) { /* hash inválido */ }
            if (target) target.scrollIntoView();
        }
    }

    if (!slug) {
        renderNotFound();
        return;
    }

    O.api.article(slug).then(function (a) {
        if (a) render(a);
        else renderNotFound();
    });
});
