// ══════════════════════════════════════════════════════════════════
// SUPABASE CONFIGURATION
// ══════════════════════════════════════════════════════════════════
// IMPORTANT: Remplacez ces valeurs par vos propres clés Supabase
// Obtenez-les depuis votre projet Supabase: Settings > API

const SUPABASE_URL = 'https://qvrstiakcpbiobjmsdlk.supabase.co'; // Ex: https://xxxxx.supabase.co
const SUPABASE_ANON_KEY = 'sb_publishable_BPIpgaD7Fe5nl4666qMbZA_M79l0C9W';

// Initialisation du client Supabase
const { createClient } = supabase;
const supabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// État de l'utilisateur
let currentUser = null;

// ══════════════════════════════════════════════════════════════════
// AUTHENTICATION FUNCTIONS
// ══════════════════════════════════════════════════════════════════

async function initAuth() {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (session) {
        currentUser = session.user;
        updateUIForLoggedInUser();
    }

    // Écouter les changements d'authentification
    supabaseClient.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_IN') {
            currentUser = session.user;
            updateUIForLoggedInUser();
        } else if (event === 'SIGNED_OUT') {
            currentUser = null;
            updateUIForLoggedOutUser();
        }
    });
}

function updateUIForLoggedInUser() {
    document.getElementById('userAvatar').classList.add('logged-in');
}

function updateUIForLoggedOutUser() {
    document.getElementById('userAvatar').classList.remove('logged-in');
}

function toggleUserMenu() {
    if (currentUser) {
        showProfile();
    } else {
        openModal('loginModal');
    }
}

async function handleSignup() {
    const email = document.getElementById('signupEmail').value.trim();
    const password = document.getElementById('signupPassword').value;
    const confirmPassword = document.getElementById('signupPasswordConfirm').value;
    const errorEl = document.getElementById('signupError');

    // Validation
    if (!email || !password || !confirmPassword) {
        showError(errorEl, 'Veuillez remplir tous les champs');
        return;
    }

    if (password !== confirmPassword) {
        showError(errorEl, 'Les mots de passe ne correspondent pas');
        return;
    }

    if (password.length < 6) {
        showError(errorEl, 'Le mot de passe doit contenir au moins 6 caractères');
        return;
    }

    // Inscription
    const { data, error } = await supabaseClient.auth.signUp({ email, password });

    if (error) {
        showError(errorEl, error.message);
        return;
    }

    // Succès
    closeModal('signupModal');
    alert('Compte créé avec succès ! Vous pouvez maintenant vous connecter.');
    openModal('loginModal');
}

async function handleLogin() {
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;
    const errorEl = document.getElementById('loginError');

    if (!email || !password) {
        showError(errorEl, 'Veuillez remplir tous les champs');
        return;
    }

    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });

    if (error) {
        showError(errorEl, 'Email ou mot de passe incorrect');
        return;
    }

    // Succès
    closeModal('loginModal');
    currentUser = data.user;
    updateUIForLoggedInUser();
}

async function handleLogout() {
    await supabaseClient.auth.signOut();
    currentUser = null;
    updateUIForLoggedOutUser();
    closeModal('profileModal');
    goHome();
}

async function showProfile() {
    if (!currentUser) return;

    document.getElementById('profileEmail').textContent = currentUser.email;

    // Charger les stats de l'utilisateur
    const stats = await loadStats();
    document.getElementById('profileMatchCount').textContent = stats.match.length;
    document.getElementById('profileCibleCount').textContent = stats.cible.length;

    openModal('profileModal');
}

// ══════════════════════════════════════════════════════════════════
// MODAL FUNCTIONS
// ══════════════════════════════════════════════════════════════════

function openModal(modalId) {
    document.getElementById(modalId).classList.add('active');
    // Réinitialiser les erreurs
    const errorEl = document.querySelector(`#${modalId} .error-message`);
    if (errorEl) errorEl.classList.remove('show');
}

function closeModal(modalId) {
    document.getElementById(modalId).classList.remove('active');
    // Réinitialiser les formulaires
    const form = document.querySelector(`#${modalId} form`);
    if (form) form.reset();
}

function switchToSignup() {
    closeModal('loginModal');
    openModal('signupModal');
}

function switchToLogin() {
    closeModal('signupModal');
    openModal('loginModal');
}

function showError(element, message) {
    element.textContent = message;
    element.classList.add('show');
}

// ══════════════════════════════════════════════════════════════════
// STORAGE WITH SUPABASE
// ══════════════════════════════════════════════════════════════════

const STORAGE_KEY = 'icestock_stats_temp'; // Pour localStorage temporaire

async function loadStats() {
    if (currentUser) {
        // Charger depuis Supabase
        try {
            const [matchData, cibleData] = await Promise.all([
                supabaseClient
                    .from('match_stats')
                    .select('*')
                    .eq('user_id', currentUser.id)
                    .order('created_at', { ascending: false }),
                supabaseClient
                    .from('cible_stats')
                    .select('*')
                    .eq('user_id', currentUser.id)
                    .order('created_at', { ascending: false })
            ]);

            return {
                match: matchData.data || [],
                cible: cibleData.data || []
            };
        } catch (error) {
            console.error('Erreur de chargement des stats:', error);
            return { match: [], cible: [] };
        }
    } else {
        // Charger depuis localStorage (temporaire)
        try {
            return JSON.parse(localStorage.getItem(STORAGE_KEY)) || { match: [], cible: [] };
        } catch {
            return { match: [], cible: [] };
        }
    }
}

async function saveMatchResult(result) {
    const matchData = {
        ...result,
        date: new Date().toLocaleDateString('fr-FR')
    };

    if (currentUser) {
        // Sauvegarder dans Supabase
        try {
            const { error } = await supabaseClient
                .from('match_stats')
                .insert([{
                    user_id: currentUser.id,
                    team1: matchData.team1,
                    team2: matchData.team2,
                    score1: matchData.score1,
                    score2: matchData.score2,
                    total_manches: matchData.totalManches,
                    date: matchData.date
                }]);

            if (error) throw error;
        } catch (error) {
            console.error('Erreur de sauvegarde:', error);
            alert('Erreur lors de la sauvegarde des statistiques');
        }
    } else {
        // Sauvegarder temporairement dans localStorage
        const stats = await loadStats();
        stats.match.push(matchData);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
        
        // Proposer de se connecter
        if (confirm('Statistiques sauvegardées temporairement. Voulez-vous créer un compte pour les conserver de façon permanente ?')) {
            openModal('signupModal');
        }
    }
}

async function saveCibleResult(result) {
    const cibleData = {
        players: result.players,
        date: new Date().toLocaleDateString('fr-FR')
    };

    if (currentUser) {
        // Sauvegarder dans Supabase
        try {
            const { error } = await supabaseClient
                .from('cible_stats')
                .insert([{
                    user_id: currentUser.id,
                    players: JSON.stringify(cibleData.players),
                    date: cibleData.date
                }]);

            if (error) throw error;
        } catch (error) {
            console.error('Erreur de sauvegarde:', error);
            alert('Erreur lors de la sauvegarde des statistiques');
        }
    } else {
        // Sauvegarder temporairement dans localStorage
        const stats = await loadStats();
        stats.cible.push(cibleData);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
        
        // Proposer de se connecter
        if (confirm('Statistiques sauvegardées temporairement. Voulez-vous créer un compte pour les conserver de façon permanente ?')) {
            openModal('signupModal');
        }
    }
}

async function clearStats() {
    if (!confirm('Effacer tout l\'historique des statistiques ?')) return;

    if (currentUser) {
        // Effacer de Supabase
        try {
            await Promise.all([
                supabaseClient.from('match_stats').delete().eq('user_id', currentUser.id),
                supabaseClient.from('cible_stats').delete().eq('user_id', currentUser.id)
            ]);
        } catch (error) {
            console.error('Erreur lors de l\'effacement:', error);
            alert('Erreur lors de l\'effacement des statistiques');
        }
    } else {
        // Effacer du localStorage
        localStorage.removeItem(STORAGE_KEY);
    }

    renderStats();
}

// ══════════════════════════════════════════════════════════════════
// NAVIGATION
// ══════════════════════════════════════════════════════════════════

function showScreen(id) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById(id).classList.add('active');
    const isHome = id === 'screenMenu';
    const isStats = id === 'screenStats';
    document.getElementById('backBtn').style.display = (isHome || isStats) ? 'none' : 'block';
}

function goHome() {
    showScreen('screenMenu');
}

function showSetup(mode) {
    showScreen(mode === 'match' ? 'screenSetupMatch' : 'screenSetupCible');
}

async function showStats() {
    await renderStats();
    showScreen('screenStats');
}

// ══════════════════════════════════════════════════════════════════
// STATS TABS
// ══════════════════════════════════════════════════════════════════

let activeTab = 'match';

function switchTab(tab) {
    activeTab = tab;
    document.getElementById('tabMatch').classList.toggle('active', tab === 'match');
    document.getElementById('tabCible').classList.toggle('active', tab === 'cible');
    document.getElementById('statsMatchContent').style.display = tab === 'match' ? 'block' : 'none';
    document.getElementById('statsCibleContent').style.display = tab === 'cible' ? 'block' : 'none';
}

async function renderStats() {
    const stats = await loadStats();
    renderMatchStats(stats.match);
    renderCibleStats(stats.cible);
    switchTab(activeTab);
}

// ══════════════════════════════════════════════════════════════════
// MATCH STATS
// ══════════════════════════════════════════════════════════════════

function renderMatchStats(matches) {
    const container = document.getElementById('statsMatchContent');

    if (matches.length === 0) {
        container.innerHTML = `<div class="empty-state"><p>Aucun match enregistré pour l'instant.</p></div>`;
        return;
    }

    const teamWins = {};
    matches.forEach(m => {
        if (!teamWins[m.team1]) teamWins[m.team1] = 0;
        if (!teamWins[m.team2]) teamWins[m.team2] = 0;
        if (m.score1 > m.score2) teamWins[m.team1]++;
        else if (m.score2 > m.score1) teamWins[m.team2]++;
    });

    const topTeam = Object.entries(teamWins).sort((a, b) => b[1] - a[1])[0];
    const avgScore = Math.round(
        matches.reduce((a, m) => a + m.score1 + m.score2, 0) / (matches.length * 2)
    );

    let html = `
    <div class="stat-kpi-row">
      <div class="stat-kpi">
        <div class="kpi-value">${matches.length}</div>
        <div class="kpi-label">Matchs joues</div>
      </div>
      <div class="stat-kpi">
        <div class="kpi-value">${topTeam ? topTeam[1] : 0}</div>
        <div class="kpi-label">Victoires — ${topTeam ? topTeam[0] : '—'}</div>
      </div>
      <div class="stat-kpi">
        <div class="kpi-value">${avgScore}</div>
        <div class="kpi-label">Score moyen</div>
      </div>
    </div>
    <div class="stat-section-title">Historique des matchs</div>
    <div class="history-list">`;

    [...matches].reverse().forEach(m => {
        const winner = m.score1 > m.score2 ? m.team1 : m.score2 > m.score1 ? m.team2 : null;
        html += `
      <div class="history-item">
        <div>
          <div class="hi-players">${m.team1} vs ${m.team2}</div>
          <div class="hi-date">${m.date} · ${m.total_manches || m.totalManches} manches</div>
          <div class="hi-winner">${winner ? 'Vainqueur : ' + winner : 'Egalite'}</div>
        </div>
        <div class="hi-score">${m.score1} – ${m.score2}</div>
      </div>`;
    });

    html += `</div>`;
    container.innerHTML = html;
}

// ══════════════════════════════════════════════════════════════════
// CIBLE STATS
// ══════════════════════════════════════════════════════════════════

function renderCibleStats(parties) {
    const container = document.getElementById('statsCibleContent');

    if (parties.length === 0) {
        container.innerHTML = `<div class="empty-state"><p>Aucune partie Cible enregistrée pour l'instant.</p></div>`;
        return;
    }

    const mancheNames = [
        { name: 'Cible centrale', max: 60 },
        { name: 'Expulsion', max: 60 },
        { name: 'Cibles du fond', max: 60 },
        { name: 'Billard', max: 60 }
    ];

    // Parser les données des joueurs si elles sont en JSON
    const parsedParties = parties.map(p => ({
        ...p,
        players: typeof p.players === 'string' ? JSON.parse(p.players) : p.players
    }));

    const allScores = parsedParties.flatMap(p => p.players.map(pl => pl.total));
    const bestScore = Math.max(...allScores);
    const avgTotal = Math.round(allScores.reduce((a, b) => a + b, 0) / allScores.length);

    let bestPlayerName = '—';
    parsedParties.forEach(p => {
        p.players.forEach(pl => {
            if (pl.total === bestScore) bestPlayerName = pl.name;
        });
    });

    const epAvgs = [0, 1, 2, 3].map(i => {
        const vals = parsedParties.flatMap(p => p.players.map(pl => pl.mancheScores[i]));
        return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0;
    });

    let html = `
    <div class="stat-kpi-row">
      <div class="stat-kpi">
        <div class="kpi-value">${parsedParties.length}</div>
        <div class="kpi-label">Parties jouees</div>
      </div>
      <div class="stat-kpi">
        <div class="kpi-value">${bestScore}</div>
        <div class="kpi-label">Meilleur score — ${bestPlayerName}</div>
      </div>
      <div class="stat-kpi">
        <div class="kpi-value">${avgTotal}</div>
        <div class="kpi-label">Score moyen</div>
      </div>
    </div>
    <div class="stat-section-title">Moyenne par epreuve</div>
    <div class="epreuve-stats">`;

    mancheNames.forEach((m, i) => {
        const pct = Math.round((epAvgs[i] / m.max) * 100);
        html += `
      <div class="epreuve-stat-card">
        <div class="es-header">
          <div class="es-name">${m.name}</div>
          <div class="es-avg">${epAvgs[i]} / ${m.max} pts moy.</div>
        </div>
        <div class="progress-bar-bg">
          <div class="progress-bar-fill" style="width:${pct}%"></div>
        </div>
      </div>`;
    });

    html += `</div>
    <div class="stat-section-title">Historique des parties</div>
    <div class="history-list">`;

    [...parsedParties].reverse().forEach(p => {
        const sorted = [...p.players].sort((a, b) => b.total - a.total);
        const winner = sorted.length > 1 && sorted[0].total !== sorted[1].total ? sorted[0].name : null;
        const scores = p.players.map(pl => `${pl.name} : ${pl.total}`).join(' · ');
        html += `
      <div class="history-item">
        <div>
          <div class="hi-players">${scores}</div>
          <div class="hi-date">${p.date}</div>
          <div class="hi-winner">${winner ? 'Vainqueur : ' + winner : ''}</div>
        </div>
        <div class="hi-score">${sorted[0].total} pts</div>
      </div>`;
    });

    html += `</div>`;
    container.innerHTML = html;
}

// ══════════════════════════════════════════════════════════════════
// MATCH STATE
// ══════════════════════════════════════════════════════════════════

let ms = {
    team1: '', team2: '',
    score1: 0, score2: 0,
    rounds1: 0, rounds2: 0,
    currentManche: 1, totalManches: 6,
    history: [],
    selectedScorer: 0,
    selectedPoints: 0
};

function startMatch() {
    ms.team1 = document.getElementById('team1Name').value || 'Equipe A';
    ms.team2 = document.getElementById('team2Name').value || 'Equipe B';
    ms.totalManches = parseInt(document.getElementById('matchManches').value) || 6;
    ms.score1 = 0;
    ms.score2 = 0;
    ms.rounds1 = 0;
    ms.rounds2 = 0;
    ms.currentManche = 1;
    ms.history = [];
    ms.selectedScorer = 0;
    ms.selectedPoints = 0;
    renderMatch();
    showScreen('screenMatch');
}

function renderMatch() {
    document.getElementById('matchTeam1Label').textContent = ms.team1;
    document.getElementById('matchTeam2Label').textContent = ms.team2;
    document.getElementById('matchTeam1Score').textContent = ms.score1;
    document.getElementById('matchTeam2Score').textContent = ms.score2;
    document.getElementById('matchTeam1Rounds').textContent = ms.rounds1 + ' manche(s)';
    document.getElementById('matchTeam2Rounds').textContent = ms.rounds2 + ' manche(s)';
    document.getElementById('matchCurrentManche').textContent = ms.currentManche;
    document.getElementById('matchTotalManches').textContent = ms.totalManches;
    document.getElementById('scorerLabel1').textContent = ms.team1;
    document.getElementById('scorerLabel2').textContent = ms.team2;
    document.getElementById('mancheTitle').textContent = 'Manche ' + ms.currentManche;

    // Leading team
    document.getElementById('team1Card').classList.toggle('leading', ms.score1 > ms.score2);
    document.getElementById('team2Card').classList.toggle('leading', ms.score2 > ms.score1);

    // Tracker
    const tracker = document.getElementById('mancheTracker');
    tracker.innerHTML = '';
    for (let i = 1; i <= ms.totalManches; i++) {
        const pip = document.createElement('div');
        pip.className = 'manche-pip' + (i < ms.currentManche ? ' done' : i === ms.currentManche ? ' active' : '');
        tracker.appendChild(pip);
    }

    // Reset scorer
    ms.selectedScorer = 0;
    ms.selectedPoints = 0;
    document.getElementById('scorerBtn1').classList.remove('selected');
    document.getElementById('scorerBtn2').classList.remove('selected');
    document.getElementById('scorerPtsWrap').classList.remove('visible');
    document.querySelectorAll('.score-btn').forEach(b => b.classList.remove('selected'));
    document.getElementById('scorerSummary').textContent = '—';
}

function selectScorer(team) {
    ms.selectedScorer = team;
    ms.selectedPoints = 0;
    document.getElementById('scorerBtn1').classList.toggle('selected', team === 1);
    document.getElementById('scorerBtn2').classList.toggle('selected', team === 2);
    document.getElementById('scorerPtsWrap').classList.add('visible');
    document.querySelectorAll('.score-btn').forEach(b => b.classList.remove('selected'));
    updateScorerSummary();
}

function selectPoints(pts) {
    ms.selectedPoints = pts;
    document.querySelectorAll('.score-btn').forEach(b => {
        b.classList.toggle('selected', parseInt(b.textContent) === pts);
    });
    updateScorerSummary();
}

function updateScorerSummary() {
    const team = ms.selectedScorer === 1 ? ms.team1 : ms.selectedScorer === 2 ? ms.team2 : null;
    const pts = ms.selectedPoints;
    if (team && pts) {
        document.getElementById('scorerSummary').textContent = `${team} marque ${pts} point${pts > 1 ? 's' : ''}`;
    } else {
        document.getElementById('scorerSummary').textContent = '—';
    }
}

function matchNext() {
    if (!ms.selectedScorer || !ms.selectedPoints) {
        alert('Veuillez sélectionner une équipe et un nombre de points !');
        return;
    }

    if (ms.selectedScorer === 1) {
        ms.score1 += ms.selectedPoints;
        ms.rounds1++;
    } else {
        ms.score2 += ms.selectedPoints;
        ms.rounds2++;
    }

    ms.history.push({ manche: ms.currentManche, scorer: ms.selectedScorer, points: ms.selectedPoints });

    if (ms.currentManche === ms.totalManches) {
        showMatchResults();
    } else {
        ms.currentManche++;
        renderMatch();
    }
}

async function showMatchResults() {
    await saveMatchResult({
        team1: ms.team1,
        team2: ms.team2,
        score1: ms.score1,
        score2: ms.score2,
        totalManches: ms.totalManches
    });

    let html = '';
    if (ms.score1 > ms.score2) {
        html = `<div class="winner-label">Vainqueur</div>
            <div class="winner-name">${ms.team1}</div>
            <div class="winner-score">${ms.score1} points contre ${ms.score2} points</div>`;
    } else if (ms.score2 > ms.score1) {
        html = `<div class="winner-label">Vainqueur</div>
            <div class="winner-name">${ms.team2}</div>
            <div class="winner-score">${ms.score2} points contre ${ms.score1} points</div>`;
    } else {
        html = `<div class="winner-label">Egalite</div>
            <div class="winner-name">${ms.score1} points chacun</div>`;
    }
    document.getElementById('resultsCard').innerHTML = html;

    let tbl = `<thead><tr><th>Manche</th><th>Marqueur</th><th>Points</th></tr></thead><tbody>`;
    ms.history.forEach(h => {
        const team = h.scorer === 1 ? ms.team1 : ms.team2;
        tbl += `<tr><td>${h.manche}</td><td>${team}</td><td>${h.points}</td></tr>`;
    });
    tbl += `<tr class="total-row"><td colspan="2"><strong>Total</strong></td><td>${ms.team1}: ${ms.score1} / ${ms.team2}: ${ms.score2}</td></tr></tbody>`;
    document.getElementById('resultsTable').innerHTML = tbl;
    showScreen('screenResults');
}

function resetMatch() {
    if (confirm('Reinitialiser le match ?')) {
        ms.score1 = 0;
        ms.score2 = 0;
        ms.rounds1 = 0;
        ms.rounds2 = 0;
        ms.currentManche = 1;
        ms.history = [];
        renderMatch();
    }
}

// ══════════════════════════════════════════════════════════════════
// CIBLE
// ══════════════════════════════════════════════════════════════════

const EPREUVES = [
    {
        id: 0,
        title: 'Epreuve 1 — Cible centrale',
        desc: '6 lancers. Visez le centre. Points selon la zone : 10-8-6-4-2-0.',
        lancers: 6,
        dirs: null,
        options: [10, 8, 6, 4, 2, 0]
    },
    {
        id: 1,
        title: 'Epreuve 2 — Expulsion',
        desc: '6 lancers. Expulsez les icestocks adverses. Points selon l\'expulsion : 10-8-6-4-2-0.',
        lancers: 6,
        dirs: null,
        options: [10, 8, 6, 4, 2, 0]
    },
    {
        id: 2,
        title: 'Epreuve 3 — Cibles du fond',
        desc: '6 lancers : 3 a gauche (G) et 3 a droite (D). Meme systeme de points que la cible centrale.',
        lancers: 6,
        dirs: ['G', 'G', 'G', 'D', 'D', 'D'],
        options: [10, 8, 6, 4, 2, 0]
    },
    {
        id: 3,
        title: 'Epreuve 4 — Billard',
        desc: '6 lancers. Poussez le icestock sur la cible. Points selon la zone atteinte : 10-8-6-4-2-0.',
        lancers: 6,
        dirs: null,
        options: [10, 8, 6, 4, 2, 0]
    }
];

let cs = {
    players: [],
    activePlayer: 0,
    currentManche: 0
};

function getTotal(player) {
    return player.scores.flat().reduce((a, b) => a + b, 0);
}

function startCible() {
    const p1 = document.getElementById('ciblePlayer1').value || 'Joueur 1';
    const p2 = document.getElementById('ciblePlayer2').value;
    cs.players = [{ name: p1, scores: [[], [], [], []] }];
    if (p2) cs.players.push({ name: p2, scores: [[], [], [], []] });
    cs.activePlayer = 0;
    cs.currentManche = 0;
    renderCible();
    showScreen('screenCible');
}

function renderCible() {
    const ep = EPREUVES[cs.currentManche];
    const player = cs.players[cs.activePlayer];

    document.getElementById('cibleCurrentManche').textContent = cs.currentManche + 1;
    document.getElementById('cibleActivePlayerName').textContent = player.name;
    document.getElementById('cibleActivePlayerTotal').textContent = getTotal(player);

    // Pip tracker
    const tracker = document.getElementById('cibleMancheTracker');
    tracker.innerHTML = '';
    for (let i = 0; i < 4; i++) {
        const pip = document.createElement('div');
        const done = cs.players.every(p => p.scores[i].length === EPREUVES[i].lancers);
        pip.className = 'manche-pip' + (done ? ' done' : i === cs.currentManche ? ' active' : '');
        tracker.appendChild(pip);
    }

    // Onglets joueurs
    const tabs = document.getElementById('ciblePlayerTabs');
    tabs.innerHTML = '';
    if (cs.players.length > 1) {
        cs.players.forEach((p, i) => {
            const btn = document.createElement('button');
            btn.className = 'pts-btn' + (i === cs.activePlayer ? ' selected' : '');
            btn.style.flex = '1';
            btn.style.padding = '10px';
            btn.textContent = p.name + '  —  ' + getTotal(p) + ' pts';
            btn.onclick = () => { cs.activePlayer = i; renderCible(); };
            tabs.appendChild(btn);
        });
    }

    // Contenu épreuve
    const content = document.getElementById('cibleMancheContent');
    content.innerHTML = `
    <div class="manche-card">
      <h3>${ep.title}</h3>
      <p>${ep.desc}</p>
      <div class="lancers-section">
        <h4>Lancers</h4>
        <div class="lancers-grid" id="lancersGrid"></div>
      </div>
    </div>`;

    const grid = document.getElementById('lancersGrid');
    for (let i = 0; i < ep.lancers; i++) {
        const row = document.createElement('div');
        row.className = 'lancer-row';

        const dir = ep.dirs
            ? `<span style="color:var(--accent);font-weight:700;font-size:.75rem;margin-left:2px">${ep.dirs[i]}</span>`
            : '';

        const currentVal = player.scores[cs.currentManche][i];
        row.innerHTML = `
      <div class="lancer-num">${i + 1}${dir}</div>
      <div class="lancer-btns" id="lbtns-${i}"></div>
      <div class="lancer-val" id="lval-${i}">${currentVal !== undefined ? currentVal + ' pts' : '—'}</div>`;
        grid.appendChild(row);

        const bc = row.querySelector(`#lbtns-${i}`);
        ep.options.forEach(pts => {
            const btn = document.createElement('button');
            btn.className = 'pts-btn' + (currentVal === pts ? ' selected' : '');
            btn.textContent = pts + ' pts';
            btn.onclick = () => {
                player.scores[cs.currentManche][i] = pts;

                // Mettre à jour le total affiché
                document.getElementById('cibleActivePlayerTotal').textContent = getTotal(player);

                // Mettre à jour les onglets joueurs
                if (cs.players.length > 1) {
                    document.querySelectorAll('#ciblePlayerTabs .pts-btn').forEach((tb, ti) => {
                        tb.textContent = cs.players[ti].name + '  —  ' + getTotal(cs.players[ti]) + ' pts';
                    });
                }

                // Mettre à jour la ligne
                bc.querySelectorAll('.pts-btn').forEach(b =>
                    b.classList.toggle('selected', parseInt(b.textContent) === pts)
                );
                document.getElementById(`lval-${i}`).textContent = pts + ' pts';
            };
            bc.appendChild(btn);
        });
    }

    document.getElementById('cibleNextBtn').textContent =
        cs.currentManche === 3 ? 'Voir les resultats' : 'Epreuve suivante';
}

function cibleNext() {
    const ep = EPREUVES[cs.currentManche];
    const player = cs.players[cs.activePlayer];

    if (player.scores[cs.currentManche].length < ep.lancers) {
        alert('Veuillez saisir les ' + ep.lancers + ' lancers pour ' + player.name + ' !');
        return;
    }

    // Si 2 joueurs, vérifier si l'autre joueur a aussi joué cette épreuve
    if (cs.players.length > 1) {
        const other = cs.players.find((p, i) =>
            i !== cs.activePlayer && p.scores[cs.currentManche].length < ep.lancers
        );
        if (other) {
            cs.activePlayer = cs.players.indexOf(other);
            renderCible();
            return;
        }
    }

    if (cs.currentManche === 3) {
        showCibleResults();
    } else {
        cs.currentManche++;
        cs.activePlayer = 0;
        renderCible();
    }
}

async function showCibleResults() {
    const mancheNames = ['Cible centrale', 'Expulsion', 'Cibles du fond', 'Billard'];

    await saveCibleResult({
        players: cs.players.map(p => ({
            name: p.name,
            total: getTotal(p),
            mancheScores: p.scores.map(s => s.reduce((a, b) => a + b, 0))
        }))
    });

    let html = '';
    if (cs.players.length > 1) {
        const [p1, p2] = cs.players;
        const s1 = getTotal(p1), s2 = getTotal(p2);
        if (s1 > s2) {
            html = `<div class="winner-label">Vainqueur</div>
              <div class="winner-name">${p1.name}</div>
              <div class="winner-score">${s1} pts contre ${s2} pts</div>`;
        } else if (s2 > s1) {
            html = `<div class="winner-label">Vainqueur</div>
              <div class="winner-name">${p2.name}</div>
              <div class="winner-score">${s2} pts contre ${s1} pts</div>`;
        } else {
            html = `<div class="winner-label">Egalite</div>
              <div class="winner-name">${s1} pts chacun</div>`;
        }
    } else {
        const p = cs.players[0];
        html = `<div class="winner-label">Score final — ${p.name}</div>
            <div class="winner-name">${getTotal(p)} pts</div>
            <div class="winner-score">sur 240 pts possibles</div>`;
    }
    document.getElementById('resultsCard').innerHTML = html;

    let tbl = `<thead><tr><th>Epreuve</th>`;
    cs.players.forEach(p => tbl += `<th>${p.name}</th>`);
    tbl += `</tr></thead><tbody>`;
    mancheNames.forEach((name, i) => {
        tbl += `<tr><td>${name}</td>`;
        cs.players.forEach(p => tbl += `<td>${p.scores[i].reduce((a, b) => a + b, 0)}</td>`);
        tbl += `</tr>`;
    });
    tbl += `<tr class="total-row"><td><strong>Total</strong></td>`;
    cs.players.forEach(p => tbl += `<td>${getTotal(p)}</td>`);
    tbl += `</tr></tbody>`;
    document.getElementById('resultsTable').innerHTML = tbl;
    showScreen('screenResults');
}

function resetCible() {
    if (confirm('Reinitialiser la partie ?')) {
        cs.players.forEach(p => p.scores = [[], [], [], []]);
        cs.activePlayer = 0;
        cs.currentManche = 0;
        renderCible();
    }
}

// ══════════════════════════════════════════════════════════════════
// INITIALIZATION
// ══════════════════════════════════════════════════════════════════

// Initialiser l'authentification au chargement de la page
initAuth();
