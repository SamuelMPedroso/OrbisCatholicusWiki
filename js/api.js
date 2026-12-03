// ============================================================
// OrbisCatholicusWiki - Cliente da API e utilitários de renderização
// Usado por todas as páginas dinâmicas (portal, categoria, artigo, pesquisa).
// ============================================================

(function () {
    'use strict';

    // Endereço da API. Pode ser sobrescrito definindo window.ORBIS_API_BASE
    // antes de carregar este script.
    var API_BASE = (window.ORBIS_API_BASE || 'http://localhost:5288/api').replace(/\/$/, '');

    // === HTTP ===
    // Retorna o JSON da resposta, ou null quando o recurso não existe (404).
    // Em falha de rede ou erro do servidor, lança exceção.
    function get(path, params) {
        var url = API_BASE + path;
        if (params) {
            var qs = Object.keys(params)
                .filter(function (k) { return params[k] !== undefined && params[k] !== null && params[k] !== ''; })
                .map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]); })
                .join('&');
            if (qs) url += '?' + qs;
        }
        return fetch(url, { headers: { 'Accept': 'application/json' } }).then(function (res) {
            if (res.status === 404) return null;
            if (!res.ok) throw new Error('HTTP ' + res.status + ' em ' + path);
            return res.json();
        });
    }

    // Igual a get(), mas nunca falha: devolve `fallback` se a API não responder.
    // Assim cada seção da página fica vazia em vez de quebrar a página inteira.
    function safeGet(path, params, fallback) {
        return get(path, params).then(function (data) {
            return data === null || data === undefined ? fallback : data;
        }).catch(function (err) {
            console.warn('[Orbis] Falha ao consultar a API:', err.message);
            return fallback;
        });
    }

    var api = {
        stats: function () { return safeGet('/portal/stats', null, null); },
        categories: function () { return safeGet('/categories', null, []); },
        category: function (slug, page, pageSize) {
            return safeGet('/categories/' + encodeURIComponent(slug), { page: page, pageSize: pageSize }, null);
        },
        featured: function (count) { return safeGet('/articles/featured', { count: count }, []); },
        recent: function (count) { return safeGet('/articles/recent', { count: count }, []); },
        popular: function (count) { return safeGet('/articles/popular', { count: count }, []); },
        article: function (slug) { return safeGet('/articles/' + encodeURIComponent(slug), null, null); },
        search: function (q, page, pageSize) {
            return safeGet('/search', { q: q, page: page, pageSize: pageSize }, null);
        }
    };

    // === Texto / HTML ===
    function esc(value) {
        if (value === null || value === undefined) return '';
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    // Conteúdo dos artigos vem como HTML do banco: passa pelo DOMPurify antes de entrar na página.
    // Se a biblioteca não carregou, exibe como texto puro (seguro, porém sem formatação).
    function sanitizeHtml(html) {
        if (!html) return '';
        if (window.DOMPurify) {
            return window.DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
        }
        return '<p>' + esc(html.replace(/<[^>]*>/g, ' ')) + '</p>';
    }

    function slugify(text) {
        return String(text || '')
            .normalize('NFD').replace(/[̀-ͯ]/g, '')
            .toLowerCase()
            .replace(/[^a-z0-9\s-]/g, '')
            .trim()
            .replace(/\s+/g, '-');
    }

    function param(name) {
        return new URLSearchParams(window.location.search).get(name);
    }

    // Ícone de categoria vindo do banco (ex.: "fas fa-cross"); só aceita classes simples.
    function iconClass(value, fallback) {
        var v = String(value || '').trim();
        return /^[a-z0-9 -]+$/i.test(v) && v ? v : (fallback || 'fas fa-folder');
    }

    // === Links ===
    var links = {
        article: function (slug) { return 'article.html?slug=' + encodeURIComponent(slug); },
        category: function (slug) { return 'category.html?slug=' + encodeURIComponent(slug); },
        search: function (q, page) {
            return 'search.html?q=' + encodeURIComponent(q) + (page && page > 1 ? '&page=' + page : '');
        }
    };

    // === Números e datas ===
    function fmtNumber(n) {
        return Number(n || 0).toLocaleString('pt-BR');
    }

    // 2847 -> "2.847"; 1234567 -> "1,2M"
    function fmtCompact(n) {
        n = Number(n || 0);
        if (n >= 1e6) return (n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + 'M';
        return fmtNumber(n);
    }

    function toDate(value) {
        if (!value) return null;
        var d = new Date(value);
        return isNaN(d.getTime()) ? null : d;
    }

    var MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

    // "14 mar 2026"
    function fmtDate(value) {
        var d = toDate(value);
        if (!d) return '';
        return d.getDate() + ' ' + MONTHS_SHORT[d.getMonth()] + ' ' + d.getFullYear();
    }

    // "Há 2 horas", "Ontem", "Há 3 dias" ou a data
    function timeAgo(value) {
        var d = toDate(value);
        if (!d) return '';
        var diffMin = Math.floor((Date.now() - d.getTime()) / 60000);
        if (diffMin < 1) return 'Agora mesmo';
        if (diffMin < 60) return 'Há ' + diffMin + (diffMin === 1 ? ' minuto' : ' minutos');
        var diffH = Math.floor(diffMin / 60);
        if (diffH < 24) return 'Há ' + diffH + (diffH === 1 ? ' hora' : ' horas');
        var diffD = Math.floor(diffH / 24);
        if (diffD === 1) return 'Ontem';
        if (diffD < 7) return 'Há ' + diffD + ' dias';
        return fmtDate(d);
    }

    function plural(n, singular, pluralForm) {
        return fmtNumber(n) + ' ' + (Number(n) === 1 ? singular : pluralForm);
    }

    // === Calendário litúrgico (calculado no navegador) ===
    function addDays(date, days) {
        var d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
        d.setDate(d.getDate() + days);
        return d;
    }

    function easterSunday(year) {
        // Algoritmo de Meeus/Jones/Butcher (calendário gregoriano)
        var a = year % 19, b = Math.floor(year / 100), c = year % 100;
        var d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
        var g = Math.floor((b - f + 1) / 3);
        var h = (19 * a + b - d - g + 15) % 30;
        var i = Math.floor(c / 4), k = c % 4;
        var l = (32 + 2 * e + 2 * i - h - k) % 7;
        var m = Math.floor((a + 11 * h + 22 * l) / 451);
        var month = Math.floor((h + l - 7 * m + 114) / 31);
        var day = ((h + l - 7 * m + 114) % 31) + 1;
        return new Date(year, month - 1, day);
    }

    function firstSundayOfAdvent(year) {
        var dec24 = new Date(year, 11, 24);
        return addDays(dec24, -dec24.getDay() - 21);
    }

    function baptismOfTheLord(year) {
        // Domingo após 6 de janeiro
        var jan6 = new Date(year, 0, 6);
        return addDays(jan6, 7 - jan6.getDay());
    }

    var WEEKDAYS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
    var MONTHS_LONG = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho',
        'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

    function weekOf(date, start) {
        return Math.floor((date - start) / (7 * 86400000)) + 1;
    }

    // Retorna { name, cssClass, label } para a data informada.
    function liturgicalDay(now) {
        var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        var y = today.getFullYear();
        var easter = easterSunday(y);
        var ashWednesday = addDays(easter, -46);
        var firstSundayLent = addDays(ashWednesday, 4);
        var pentecost = addDays(easter, 49);
        var advent = firstSundayOfAdvent(y);
        var christmas = new Date(y, 11, 25);
        var baptism = baptismOfTheLord(y);
        var weekday = WEEKDAYS[today.getDay()];
        var dateText = today.getDate() + ' de ' + MONTHS_LONG[today.getMonth()] + ' de ' + y;
        var season, cssClass, detail = weekday;

        if (today >= advent && today < christmas) {
            season = 'Advento'; cssClass = 'lit-advent';
            detail = weekday + ' da ' + weekOf(today, advent) + 'ª Semana';
        } else if (today >= christmas || today <= baptism) {
            season = 'Tempo do Natal'; cssClass = 'lit-feast';
        } else if (today >= ashWednesday && today < easter) {
            season = 'Quaresma'; cssClass = 'lit-lent';
            detail = today < firstSundayLent
                ? weekday + ' depois das Cinzas'
                : weekday + ' da ' + weekOf(today, firstSundayLent) + 'ª Semana';
        } else if (today >= easter && today <= pentecost) {
            season = 'Tempo Pascal'; cssClass = 'lit-feast';
            detail = weekday + ' da ' + weekOf(today, easter) + 'ª Semana';
        } else {
            season = 'Tempo Comum'; cssClass = 'lit-ordinary';
        }

        return { name: season, cssClass: cssClass, label: dateText + ' · ' + detail };
    }

    // === Pedaços de HTML reutilizados ===
    function emptyItem(text) {
        return '<li class="empty-state">' + esc(text) + '</li>';
    }

    function emptyBlock(text) {
        return '<p class="empty-state">' + esc(text) + '</p>';
    }

    function statusBadge(name, color) {
        if (!name) return '';
        var bg = /^#[0-9a-f]{3,8}$/i.test(color || '') ? color : 'var(--text-muted)';
        return '<span class="badge badge-status" style="background: ' + bg + ';">' + esc(name) + '</span>';
    }

    // Lista lateral de categorias (comum a todas as páginas)
    function renderSidebarCategories(listEl, categories, opts) {
        if (!listEl) return;
        opts = opts || {};
        var items = (categories || []).map(function (c) {
            var href = opts.anchors ? '#' + c.slug : links.category(c.slug);
            var active = opts.activeSlug === c.slug ? ' class="active"' : '';
            return '<li' + active + '><a href="' + esc(href) + '"><i class="' + esc(iconClass(c.iconClass)) + '"></i> ' +
                esc(c.name) + '</a></li>';
        });
        if (opts.prepend) items.unshift(opts.prepend);
        listEl.innerHTML = items.length ? items.join('') : emptyItem('Nenhuma categoria cadastrada.');
    }

    // Preenche o campo de busca do cabeçalho com o termo atual
    function syncHeaderSearch(q) {
        var input = document.querySelector('.header-search input[name="q"]');
        if (input && q) input.value = q;
    }

    window.Orbis = {
        API_BASE: API_BASE,
        api: api,
        esc: esc,
        sanitizeHtml: sanitizeHtml,
        slugify: slugify,
        param: param,
        iconClass: iconClass,
        links: links,
        fmtNumber: fmtNumber,
        fmtCompact: fmtCompact,
        fmtDate: fmtDate,
        timeAgo: timeAgo,
        plural: plural,
        liturgicalDay: liturgicalDay,
        emptyItem: emptyItem,
        emptyBlock: emptyBlock,
        statusBadge: statusBadge,
        renderSidebarCategories: renderSidebarCategories,
        syncHeaderSearch: syncHeaderSearch
    };
})();
