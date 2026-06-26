const BASE_URL = "https://chronos-backend-went.onrender.com";

/* ---------------------------
   AUTH HEADERS
--------------------------- */
function adminHeaders() {
    return {
        "username": localStorage.getItem("chronos_user"),
        "password": localStorage.getItem("chronos_pass")
    };
}

/* ---------------------------
   GLOBAL STATE
--------------------------- */
let matchPlayers = [];
window.allProfiles = [];

/* ---------------------------
   DATA
--------------------------- */
async function getPlayers() {
    const res = await fetch(`${BASE_URL}/players`);
    const data = await res.json();
    return data.players;
}

async function getMatches() {
    const res = await fetch(`${BASE_URL}/matches`);
    const data = await res.json();
    return data.matches;
}

async function getPlayerStats(name) {
    const res = await fetch(`${BASE_URL}/players/${encodeURIComponent(name)}/stats`);
    return await res.json();
}

/* ---------------------------
   MATCH BUILDER
--------------------------- */
function addToMatch(name) {
    if (!matchPlayers.find(p => p.name === name)) {
        matchPlayers.push({
            name,
            kills: 0,
            placement: matchPlayers.length + 1
        });
        renderMatchBuilder();
    }
}

function removeFromMatch(name) {
    matchPlayers = matchPlayers.filter(p => p.name !== name);
    matchPlayers.forEach((p, i) => p.placement = i + 1);
    renderMatchBuilder();
}

function updateKills(name, value) {
    const player = matchPlayers.find(p => p.name === name);
    if (player) player.kills = parseInt(value) || 0;
}

function moveUp(index) {
    if (index === 0) return;
    [matchPlayers[index - 1], matchPlayers[index]] =
    [matchPlayers[index], matchPlayers[index - 1]];
    matchPlayers.forEach((p, i) => p.placement = i + 1);
    renderMatchBuilder();
}

function moveDown(index) {
    if (index === matchPlayers.length - 1) return;
    [matchPlayers[index + 1], matchPlayers[index]] =
    [matchPlayers[index], matchPlayers[index + 1]];
    matchPlayers.forEach((p, i) => p.placement = i + 1);
    renderMatchBuilder();
}

async function renderMatchBuilder() {
    const players = await getPlayers();

    const search = (document.getElementById("playerSearch")?.value || "").toLowerCase();

    const availableContainer = document.getElementById("availablePlayers");
    const selectedContainer = document.getElementById("selectedPlayers");

    if (!availableContainer || !selectedContainer) return;

    availableContainer.innerHTML = players
        .filter(p => p.name.toLowerCase().includes(search))
        .map(p => `
            <div class="playerRow">
                <span>${p.name}</span>
                <button onclick="addToMatch('${p.name}')">Add</button>
            </div>
        `).join("");

    selectedContainer.innerHTML = matchPlayers.map((p, i) => `
        <div class="playerRow">
            <div>
                <strong>#${p.placement}</strong> ${p.name}
            </div>
            <div>
                <input type="number" min="0" value="${p.kills}"
                    onchange="updateKills('${p.name}', this.value)" style="width:60px;" />
                <button onclick="moveUp(${i})">↑</button>
                <button onclick="moveDown(${i})">↓</button>
                <button onclick="removeFromMatch('${p.name}')">X</button>
            </div>
        </div>
    `).join("");
}

function updatePlayerSearch() {
    renderMatchBuilder();
}

/* ---------------------------
   SUBMIT MATCH
--------------------------- */
async function submitMatch() {
    if (matchPlayers.length === 0) {
        alert("No players in match.");
        return;
    }

    const payload = matchPlayers.map(p => ({
        name: p.name,
        placement: p.placement,
        kills: p.kills,
        players: matchPlayers.length
    }));

    const res = await fetch(`${BASE_URL}/score`, {
    	method: "POST",
    	headers: {
        	"Content-Type": "application/json",
        	...adminHeaders()
    	},
    	body: JSON.stringify(payload)
    });

    const data = await res.json();

    alert(`Match saved: ${data.match_id}`);

    matchPlayers = [];
    await renderMatchBuilder();
}

/* ---------------------------
   PLAYER ADMIN
--------------------------- */
async function addPlayer() {
    const input = document.getElementById("newPlayerName");
    const status = document.getElementById("playerStatus");

    const name = input.value.trim();
    if (!name) return status.innerText = "Enter a player name.";

    const res = await fetch(`${BASE_URL}/players?name=${encodeURIComponent(name)}`, {
        method: "POST",
        headers: adminHeaders()
    });

    const data = await res.json();

    status.innerText = data.message || data.error;
    input.value = "";
    await renderPlayerList();
}

async function deletePlayer(id) {
    await fetch(`${BASE_URL}/players/${id}`, {
        method: "DELETE",
        headers: adminHeaders()
    });

    await renderPlayerList();
}

function startRename(id, oldName) {
    const container = document.getElementById(`player-${id}`);

    container.innerHTML = `
        <input id="rename-${id}" value="${oldName}">
        <button onclick="confirmRename(${id})">Save</button>
        <button onclick="renderPlayerList()">Cancel</button>
    `;
}

async function confirmRename(id) {
    const input = document.getElementById(`rename-${id}`);
    const newName = input.value.trim();
    const oldName = input.defaultValue;

    await fetch(`${BASE_URL}/players/${encodeURIComponent(oldName)}/rename?new_name=${encodeURIComponent(newName)}`, {
        method: "PUT",
        headers: adminHeaders()
    });

    await renderPlayerList();
}

async function renderPlayerList() {
    const players = await getPlayers();
    const container = document.getElementById("playerList");

    container.innerHTML = players.map(p => `
        <div class="playerRow" id="player-${p.id}">
            <span>${p.name}</span>
            <div>
                <button onclick="startRename(${p.id}, '${p.name}')">Rename</button>
                <button onclick="deletePlayer(${p.id})">Delete</button>
            </div>
        </div>
    `).join("");
}

async function loadAdminMatch() {
    const match_id = document.getElementById("matchSelector").value;
    if (!match_id) return;

    const matches = await getMatches();

    const matchPlayers = matches.filter(m => m.match_id === match_id);

    const container = document.getElementById("adminMatchEditor");

    container.innerHTML = matchPlayers.map(p => `
        <div class="matchRow">

            <span style="width:180px;">
                ${p.name}
            </span>

            <span>
                🪖 <input id="adm-kills-${p.name}" value="${p.kills}" style="width:60px;">
            </span>

            <span>
                # <input id="adm-place-${p.name}" value="${p.placement}" style="width:50px;">
            </span>

        </div>
    `).join("") + `
        <button onclick="saveAdminMatch('${match_id}')">
            Save Match Changes
        </button>
    `;
}

/* ---------------------------
   MATCH HISTORY (UPDATED EDITABLE UI)
--------------------------- */

function isAdmin() {
    const user = localStorage.getItem("chronos_user");
    return user === "KenworthOP";
}

function updateAdminUI() {
    const adminButton = document.getElementById("adminButton");
    const loginButton = document.getElementById("loginButton");
    const logoutButton = document.getElementById("logoutButton");

    if (!adminButton || !loginButton || !logoutButton) return;

    if (isAdmin()) {
        adminButton.style.display = "block";
        loginButton.style.display = "none";
        logoutButton.style.display = "block";
    } else {
        adminButton.style.display = "none";
        loginButton.style.display = "block";
        logoutButton.style.display = "none";
    }
}

async function renderMatchHistory() {
    const matches = await getMatches();
    const content = document.getElementById("content");

    const grouped = {};
    matches.forEach(m => {
        if (!grouped[m.match_id]) grouped[m.match_id] = [];
        grouped[m.match_id].push(m);
    });

    content.innerHTML = `
        <h2>Match History</h2>
        <div id="matchHistoryContainer"></div>
    `;

    document.getElementById("matchHistoryContainer").innerHTML =
        Object.keys(grouped).map(id => {

            const players = grouped[id].sort((a, b) => a.placement - b.placement);

            return `
                <div class="card matchCard">
                    <h3>🎮 ${id}</h3>

                    ${players.map(p => `
                        <div class="matchRow">
                            <span>#${p.placement} ${p.name}</span>
                            <span>⚔️ ${p.kills}</span>
                            <span>⭐ ${p.score.toFixed(2)}</span>
                        </div>
                    `).join("")}

                </div>
            `;
        }).join("");
}

/* ---------------------------
   SAVE MATCH EDIT (NEW)
--------------------------- */
async function saveMatchEdit(match_id, name) {
    if (!isAdmin()) {
        alert("You are not allowed to edit match history.");
        return;
    }

    const placement = document.getElementById(`pl-${match_id}-${name}`).value;
    const kills = document.getElementById(`ki-${match_id}-${name}`).value;

    const res = await fetch(`${BASE_URL}/matches/edit`, {
        method: "PUT",
        headers: {
            "Content-Type": "application/json",
            ...adminHeaders()
        },
        body: JSON.stringify({
            match_id,
            name,
            placement: parseInt(placement),
            kills: parseInt(kills)
        })
    });

    const data = await res.json();

    if (data.error) {
        alert(data.error);
        return;
    }

    renderMatchHistory();
}
/* ---------------------------
   PAGE SYSTEM
--------------------------- */
async function showPage(pageName) {
    const content = document.getElementById("content");

    if (pageName === "Dashboard") {
        const players = await getPlayers();
        const matches = await getMatches();

        const totalMatches = new Set(matches.map(m => m.match_id)).size;

        content.innerHTML = `
    <h2>Dashboard</h2>

    <div class="dashboard-cards">

        <div class="card">
            <h3>Total Players</h3>
            <p>${players.length}</p>
        </div>

        <div class="card">
            <h3>Total Matches</h3>
            <p>${totalMatches}</p>
        </div>

    </div>

    <div class="card">
        <h3>Rating System Information</h3>

        <p>
            -⭐ Rating is a player's game score. It is based on both
            placement and kills. Winning matters a lot, but getting kills can also
            improve a player's rating.
        </p>

        <p>
            -⚔️ Kills shows how many eliminations a player got in that match.
        </p>

        <p>
            -🏆 Placement shows where the player finished in the match.
            A lower placement number is better, so 1st place is the best possible finish.
        </p>

        <p>
            -Avg Rating shows how well a player performs on average across
            their matches. Avg Last 10 rating shows recent form, while Avg All Time rating
            shows overall performance.
        </p>

        <p>
            -A perfect game rating is 99.9, and it can only happen if a player
            gets 1st place with an extremely high number of kills.
        </p>
    </div>
`;
        return;
    }

    if (pageName === "Admin Login") {
    content.innerHTML = `
        <h2>Admin Login</h2>

        <div class="card">

            <input
                id="loginUsername"
                placeholder="Username"
                style="width:100%; margin-bottom:10px;"
            >

            <input
                id="loginPassword"
                type="password"
                placeholder="Password"
                style="width:100%; margin-bottom:10px;"
            >

            <button onclick="loginAdmin()">
                Login
            </button>

            <p id="loginStatus"></p>

        </div>
    `;

    return;
}

    if (pageName === "Admin Panel") {
        content.innerHTML = `
    		<h2>Admin Panel</h2>

    		<div style="display:grid; grid-template-columns: 1fr 1fr; gap:20px;">

        		<!-- LEFT SIDE -->
        		<div>
            		<div class="card">
                		<h3>Add Player</h3>
                		<input id="newPlayerName" placeholder="Enter player name">
                		<button onclick="addPlayer()">Add Player</button>
               		 	<p id="playerStatus"></p>
           		</div>

            		<div class="card">
                		<h3>Players</h3>
                		<div id="playerList"></div>
            		</div>
        	</div>

        	<!-- RIGHT SIDE -->
        	<div>

            		<div class="card">
                		<h3>Match Builder</h3>
                		<input id="playerSearch" oninput="updatePlayerSearch()" placeholder="Search">
                		<div id="availablePlayers"></div>
                		<div id="selectedPlayers"></div>
                		<button onclick="submitMatch()">Submit Match</button>
            		</div>

            		<div class="card">
                		<h3>Match Editor (Admin Only)</h3>

                		<select id="matchSelector" onchange="loadAdminMatch()">
                    			<option value="">Select a match</option>
                		</select>

                		<div id="adminMatchEditor"></div>
            		</div>

        	</div>

    	</div>
`;

        renderPlayerList();
        renderMatchBuilder();
	loadAdminMatchesDropdown();
        return;
    }

    if (pageName === "Match History") {
        await renderMatchHistory();
        return;
    }

    if (pageName === "Player Profiles") {
        await renderPlayerProfiles();
        return;
    }
    
    if (pageName === "Leaderboards") {
    	content.innerHTML = `
        	<h2>Leaderboards</h2>

        	<div class="card">
            		<button onclick="loadLeaderboard('total_kills')">Total Kills</button>
            		<button onclick="loadLeaderboard('kills_per_game')">Kills Per Game</button>
            		<button onclick="loadLeaderboard('avg_placement')">Avg Placement</button>
            		<button onclick="loadLeaderboard('avg_rating_all')">Avg Rating (All Time)</button>
            		<button onclick="loadLeaderboard('avg_rating_last10')">Avg Rating (Last 10)</button>
       	    	</div>

        	<h3 id="leaderboardTitle"></h3>
        	<div id="leaderboardContent"></div>
    `;
    return;
}

    content.innerHTML = `<h2>${pageName}</h2>`;
}

window.onload = () => {
    updateAdminUI();
    showPage("Dashboard");
};

/* ---------------------------
   PLAYER PROFILES
--------------------------- */
async function renderPlayerProfiles() {
    const players = await getPlayers();
    window.allProfiles = players;

    const content = document.getElementById("content");

    content.innerHTML = `
        <h2>Player Profiles</h2>

        <input id="profileSearch" placeholder="Search players..."
            oninput="filterProfiles()"
            style="width:100%; padding:10px; margin-bottom:15px;" />

        <div style="display:flex; gap:20px;">
            <div style="flex:1;">
                <div id="profileList"></div>
            </div>

            <div style="flex:2;">
                <div id="profileDetails">
                    <p>Select a player</p>
                </div>
            </div>
        </div>
    `;

    renderProfileList(players);
}

function renderProfileList(players) {
    document.getElementById("profileList").innerHTML =
        players.map(p => `
            <div class="playerRow" style="cursor:pointer;"
                onclick="openProfile('${p.name}')">
                ${p.name}
            </div>
        `).join("");
}

function filterProfiles() {
    const search = document.getElementById("profileSearch").value.toLowerCase();

    renderProfileList(
        window.allProfiles.filter(p =>
            p.name.toLowerCase().includes(search)
        )
    );
}

async function openProfile(name) {
    const data = await getPlayerStats(name);
    const container = document.getElementById("profileDetails");

    if (data.error) {
        container.innerHTML = `<p>${data.error}</p>`;
        return;
    }

    container.innerHTML = `
        <div class="card">
    		<h3>${data.name}</h3>

    		<p>Total Matches: ${data.total_matches}</p>
    		<p>Total Kills: ${data.total_kills}</p>
		<p>Total Wins: ${data.total_wins}</p>
		<p>Win Rate: ${(data.win_rate * 100).toFixed(1)}%</p>

    		<p>Avg Kills: ${data.avg_kills.toFixed(2)}</p>
    		<p>Avg Placement: ${data.avg_placement.toFixed(2)}</p>

    		<p>Best Score: ${data.best_score.toFixed(2)}</p>

    		<hr>

    		<p><strong>Avg Rating (All Time):</strong> ${data.avg_score.toFixed(2)}</p>
    		<p><strong>Avg Rating (Last 10 Games):</strong> ${data.avg_score_last10.toFixed(2)}</p>
	</div>

        <div class="card">
            <h3>Recent Matches</h3>
            ${data.history.map(h => `
    		<div class="matchRow">
       			🏆 ${h.placement}/${h.players} | ⚔️ ${h.kills} | ⭐ ${h.score.toFixed(2)}
    		</div>
	    `).join("")}
        </div>
    `;
}

async function loadAdminMatchesDropdown() {
    const matches = await getMatches();

    const uniqueMatches = [...new Set(matches.map(m => m.match_id))];

    const selector = document.getElementById("matchSelector");

    selector.innerHTML = `
        <option value="">Select a match</option>
        ${uniqueMatches.map(id => `
            <option value="${id}">${id}</option>
        `).join("")}
    `;
}

async function saveAdminMatch(match_id) {
    const matches = await getMatches();
    const matchPlayers = matches.filter(m => m.match_id === match_id);

    for (const p of matchPlayers) {
        const placement = document.getElementById(`adm-place-${p.name}`).value;
        const kills = document.getElementById(`adm-kills-${p.name}`).value;

        await fetch(`${BASE_URL}/matches/edit`, {
    		method: "PUT",
    		headers: {
        		"Content-Type": "application/json",
        		...adminHeaders()
    		},
    		body: JSON.stringify({
        		match_id,
        		name: p.name,
        		placement: parseInt(placement),
        		kills: parseInt(kills)
    		})
	});
    }

    alert("Match updated successfully");
}

async function loadLeaderboard(type) {
    const res = await fetch(`${BASE_URL}/leaderboard`);
    const data = await res.json();

    let list = data.leaderboard;

    const title = document.getElementById("leaderboardTitle");
    const container = document.getElementById("leaderboardContent");

    if (type === "total_kills") {
        title.innerText = "Total Kills Leaderboard";
        list.sort((a, b) => b.total_kills - a.total_kills);

        container.innerHTML = list.map(p => `
            <div class="matchRow">
                ${p.name} — ${p.total_kills} kills
            </div>
        `).join("");
    }

    if (type === "kills_per_game") {
        title.innerText = "Kills Per Game Leaderboard";
        list.sort((a, b) => (b.total_kills / b.matches) - (a.total_kills / a.matches));

        container.innerHTML = list.map(p => `
            <div class="matchRow">
                ${p.name} — ${(p.total_kills / p.matches).toFixed(2)} KPG
            </div>
        `).join("");
    }

    if (type === "avg_placement") {
    	title.innerText = "Average Placement Leaderboard";

    	list.sort((a, b) => a.avg_placement - b.avg_placement);

    	container.innerHTML = list.map(p => `
        	<div class="matchRow">
            		${p.name} — 🏆 ${p.avg_placement.toFixed(2)}
        	</div>
   	`).join("");
    }
    if (type === "avg_rating_all") {
        title.innerText = "Avg Rating (All Time)";

        list.sort((a, b) => b.avg_score - a.avg_score);

        container.innerHTML = list.map(p => `
            <div class="matchRow">
                ${p.name} — ⭐ ${p.avg_score.toFixed(2)}
            </div>
        `).join("");
    }

    if (type === "avg_rating_last10") {
    	title.innerText = "Avg Rating (Last 10 Games)";

    	list.sort((a, b) => b.avg_score_last10 - a.avg_score_last10);

    	container.innerHTML = list.map(p => `
        	<div class="matchRow">
            		${p.name} — ⭐ ${p.avg_score_last10.toFixed(2)}
        	</div>
    	`).join("");
    }
}

/* ---------------------------
   ADMIN LOGIN
--------------------------- */

async function adminLogin() {

    const username = prompt("Username:");
    if (username === null) return;

    const password = prompt("Password:");
    if (password === null) return;

    localStorage.setItem("chronos_user", username);
    localStorage.setItem("chronos_pass", password);

    const res = await fetch(`${BASE_URL}/admin/check`, {
        headers: adminHeaders()
    });

    if (!res.ok) {
        localStorage.removeItem("chronos_user");
        localStorage.removeItem("chronos_pass");

        alert("Invalid username or password.");
        return;
    }

    alert("Logged in as admin.");

    location.reload();
}

function adminLogout() {

    localStorage.removeItem("chronos_user");
    localStorage.removeItem("chronos_pass");

    alert("Logged out.");

    location.reload();
}