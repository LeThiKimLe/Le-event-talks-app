// App State Management
const state = {
    updates: [],
    filteredUpdates: [],
    selectedUpdateId: null,
    searchQuery: '',
    activeCategory: 'all',
    selectedTemplate: 'standard'
};

// DOM Elements cache
const elements = {
    updatesContainer: document.getElementById('updates-container'),
    searchInput: document.getElementById('search-input'),
    categoryFilters: document.getElementById('category-filters'),
    refreshBtn: document.getElementById('refresh-btn'),
    spinner: document.getElementById('spinner'),
    syncTime: document.getElementById('sync-time'),
    
    // Stats
    statTotal: document.getElementById('stat-total'),
    statFeatures: document.getElementById('stat-features'),
    statAnnouncements: document.getElementById('stat-announcements'),
    
    // Counts
    countAll: document.getElementById('count-all'),
    countFeature: document.getElementById('count-feature'),
    countAnnounce: document.getElementById('count-announce'),
    countBug: document.getElementById('count-bug'),
    countDeprecate: document.getElementById('count-deprecate'),
    
    // Tweet Drawer
    tweetDrawer: document.getElementById('tweet-drawer'),
    drawerClose: document.getElementById('drawer-close'),
    drawerCancel: document.getElementById('drawer-cancel'),
    drawerBackdrop: document.getElementById('drawer-backdrop'),
    previewBadge: document.getElementById('preview-badge'),
    previewDate: document.getElementById('preview-date'),
    previewSnippet: document.getElementById('preview-snippet'),
    tweetTextarea: document.getElementById('tweet-textarea'),
    charCount: document.getElementById('char-count'),
    btnPostTweet: document.getElementById('btn-post-tweet'),
    templateButtons: document.querySelectorAll('.btn-template')
};

// Initialize Application
document.addEventListener('DOMContentLoaded', () => {
    setupEventListeners();
    fetchUpdates(false);
});

// Event Listeners Setup
function setupEventListeners() {
    // Refresh feed button
    elements.refreshBtn.addEventListener('click', () => {
        fetchUpdates(true);
    });

    // Real-time search
    elements.searchInput.addEventListener('input', (e) => {
        state.searchQuery = e.target.value.toLowerCase().trim();
        renderUpdates();
    });

    // Category pills filter
    elements.categoryFilters.addEventListener('click', (e) => {
        const pill = e.target.closest('.pill');
        if (!pill) return;

        // Toggle active class
        document.querySelectorAll('#category-filters .pill').forEach(btn => btn.classList.remove('active'));
        pill.classList.add('active');

        state.activeCategory = pill.dataset.category;
        renderUpdates();
    });

    // Close Drawer
    elements.drawerClose.addEventListener('click', closeTweetDrawer);
    elements.drawerCancel.addEventListener('click', closeTweetDrawer);
    elements.drawerBackdrop.addEventListener('click', closeTweetDrawer);

    // Tweet template selectors
    elements.templateButtons.forEach(btn => {
        btn.addEventListener('click', (e) => {
            elements.templateButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            state.selectedTemplate = btn.dataset.template;
            
            // Re-populate tweet text
            populateTweetComposer();
        });
    });

    // Real-time character count validation
    elements.tweetTextarea.addEventListener('input', () => {
        updateCharCount(elements.tweetTextarea.value.length);
    });

    // Launch Twitter Web Intent
    elements.btnPostTweet.addEventListener('click', () => {
        const tweetText = elements.tweetTextarea.value.trim();
        if (!tweetText) return;
        
        // Open Web Intent in a new tab
        const twitterIntentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}`;
        window.open(twitterIntentUrl, '_blank', 'noopener,noreferrer');
    });
}

// Fetch Data from Flask API
async function fetchUpdates(forceRefresh = false) {
    // Start spinning
    elements.spinner.classList.add('spinning');
    elements.refreshBtn.disabled = true;
    
    // If not forced and we have updates rendered, show loader inside button only.
    // If forced or first load, show shimmer cards
    if (forceRefresh || state.updates.length === 0) {
        showShimmerPlaceholders();
    }
    
    try {
        const response = await fetch(`/api/updates?refresh=${forceRefresh}`);
        if (!response.ok) throw new Error('API fetch failed');
        
        const data = await response.json();
        
        if (data.status === 'success') {
            state.updates = data.updates;
            
            // Update sync time
            const lastFetched = new Date(data.last_fetched * 1000);
            elements.syncTime.textContent = lastFetched.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            
            // Calculate and display stats
            calculateStats();
            
            // Render updates
            renderUpdates();
        } else {
            showErrorState(data.message || 'Unknown error occurred.');
        }
    } catch (error) {
        console.error('Error:', error);
        showErrorState('Could not retrieve release notes. Please check your internet connection and try again.');
    } finally {
        // Stop spinning
        elements.spinner.classList.remove('spinning');
        elements.refreshBtn.disabled = false;
    }
}

// Show Loading Placeholders
function showShimmerPlaceholders() {
    elements.updatesContainer.innerHTML = `
        <div class="shimmer-card"></div>
        <div class="shimmer-card"></div>
        <div class="shimmer-card"></div>
    `;
}

// Show Error Message
function showErrorState(message) {
    elements.updatesContainer.innerHTML = `
        <div class="empty-state">
            <i class="fa-solid fa-triangle-exclamation" style="color: var(--color-deprecate)"></i>
            <h3>Failed to Load Feed</h3>
            <p>${message}</p>
            <button class="btn-refresh" onclick="fetchUpdates(true)">
                <i class="fa-solid fa-rotate"></i> Try Again
            </button>
        </div>
    `;
}

// Calculate Statistics and Pill Counts
function calculateStats() {
    const total = state.updates.length;
    const features = state.updates.filter(u => u.category.toLowerCase().includes('feature')).length;
    const announcements = state.updates.filter(u => u.category.toLowerCase().includes('announce')).length;
    const bugFixes = state.updates.filter(u => u.category.toLowerCase().includes('bug')).length;
    const deprecations = state.updates.filter(u => u.category.toLowerCase().includes('deprecat')).length;
    
    // Update Stats Display
    elements.statTotal.textContent = total;
    elements.statFeatures.textContent = features;
    elements.statAnnouncements.textContent = announcements;
    
    // Update Pill Count Badges
    elements.countAll.textContent = total;
    elements.countFeature.textContent = features;
    elements.countAnnounce.textContent = announcements;
    elements.countBug.textContent = bugFixes;
    elements.countDeprecate.textContent = deprecations;
}

// Render filtered lists
function renderUpdates() {
    // Filter updates
    state.filteredUpdates = state.updates.filter(update => {
        // Category Filter
        const matchesCategory = state.activeCategory === 'all' || 
            update.category.toLowerCase().includes(state.activeCategory.toLowerCase());
            
        // Search Filter
        const matchesSearch = !state.searchQuery || 
            update.plain_text.toLowerCase().includes(state.searchQuery) ||
            update.category.toLowerCase().includes(state.searchQuery) ||
            update.date.toLowerCase().includes(state.searchQuery);
            
        return matchesCategory && matchesSearch;
    });

    if (state.filteredUpdates.length === 0) {
        elements.updatesContainer.innerHTML = `
            <div class="empty-state">
                <i class="fa-regular fa-folder-open"></i>
                <h3>No updates found</h3>
                <p>Try adjusting your search terms or selecting a different category filter.</p>
            </div>
        `;
        return;
    }

    // Render cards
    elements.updatesContainer.innerHTML = state.filteredUpdates.map(update => {
        const catClass = getCategoryClass(update.category);
        const isSelected = state.selectedUpdateId === update.id ? 'selected' : '';
        
        return `
            <div class="update-card ${catClass} ${isSelected}" data-id="${update.id}">
                <div class="card-header">
                    <div class="card-meta">
                        <span class="category-badge cat-badge-${catClass.replace('cat-', '')}">${update.category}</span>
                        <span class="card-date">${update.date}</span>
                    </div>
                    <div class="card-checkbox">
                        <i class="fa-solid fa-check"></i>
                    </div>
                </div>
                <div class="card-body">
                    ${update.html_content}
                </div>
            </div>
        `;
    }).join('');

    // Re-attach card selection listeners
    document.querySelectorAll('.update-card').forEach(card => {
        card.addEventListener('click', () => {
            const updateId = card.dataset.id;
            toggleCardSelection(updateId);
        });
    });
}

// Category String to CSS Class Mapping
function getCategoryClass(category) {
    const cat = category.toLowerCase();
    if (cat.includes('feature')) return 'cat-feature';
    if (cat.includes('announce')) return 'cat-announce';
    if (cat.includes('bug')) return 'cat-bug';
    if (cat.includes('deprecat')) return 'cat-deprecate';
    return 'cat-update';
}

// Handle card selection
function toggleCardSelection(updateId) {
    if (state.selectedUpdateId === updateId) {
        // Clicked the already active card: Deselect it
        state.selectedUpdateId = null;
        closeTweetDrawer();
    } else {
        // Select new card
        state.selectedUpdateId = updateId;
        openTweetDrawer();
    }
    
    // Re-render to update selected visuals
    renderUpdates();
}

// Open Composer Drawer
function openTweetDrawer() {
    elements.tweetDrawer.classList.add('open');
    elements.drawerBackdrop.classList.add('active');
    
    // Fill the drawer details
    populateTweetComposer();
}

// Close Composer Drawer
function closeTweetDrawer() {
    state.selectedUpdateId = null;
    elements.tweetDrawer.classList.remove('open');
    elements.drawerBackdrop.classList.remove('active');
    
    // Unhighlight active cards in HTML
    document.querySelectorAll('.update-card').forEach(card => {
        card.classList.remove('selected');
    });
}

// Formulate Tweet Content
function populateTweetComposer() {
    const update = state.updates.find(u => u.id === state.selectedUpdateId);
    if (!update) return;

    // Fill metadata preview
    const catClass = getCategoryClass(update.category);
    elements.previewBadge.textContent = update.category;
    elements.previewBadge.className = `badge cat-badge-${catClass.replace('cat-', '')}`;
    elements.previewDate.textContent = update.date;
    elements.previewSnippet.textContent = update.plain_text;

    // Formulate tweet text with safe truncation logic
    let tweetText = generateTweetText(update, state.selectedTemplate);
    
    elements.tweetTextarea.value = tweetText;
    updateCharCount(tweetText.length);
}

// Smart Tweet Generator with character length constraints
function generateTweetText(update, template) {
    const link = update.link;
    const category = update.category;
    const date = update.date;
    const fullText = update.plain_text;
    
    // Twitter link count is standard 23 chars, but let's use the actual URL length for strict formatting
    // or standard 23 characters for Twitter limit calculation.
    const urlLength = Math.max(23, link.length);
    
    // Buffer for text layout (newlines, hash tags, metadata headings)
    let staticText = "";
    
    if (template === 'hype') {
        staticText = `🚀 BigQuery dropped a new ${category}! (${date})\n\n""\n\nFull details: ${link}\n#GCP #BigQuery #Data`;
    } else if (template === 'minimal') {
        staticText = `BigQuery ${category} (${date}): ""\n\n${link}`;
    } else {
        // 'standard' template
        staticText = `📢 New BigQuery ${category} (${date}):\n\n""\n\nRead details: ${link}\n#GCP #BigQuery`;
    }
    
    // Total character budget is 280
    // Static text contains empty double quotes "" (2 characters) that will hold the snippet, plus the link placeholder.
    // So the actual space for the snippet is:
    const baseLengthWithoutSnippet = staticText.length - 2 - link.length + urlLength;
    const maxSnippetLength = 280 - baseLengthWithoutSnippet - 3; // -3 for "..." ellipsis
    
    let snippet = fullText;
    if (snippet.length > maxSnippetLength) {
        snippet = snippet.substring(0, maxSnippetLength).trim() + '...';
    }
    
    // Assemble final output
    if (template === 'hype') {
        return `🚀 BigQuery dropped a new ${category}! (${date})\n\n"${snippet}"\n\nFull details: ${link}\n#GCP #BigQuery #Data`;
    } else if (template === 'minimal') {
        return `BigQuery ${category} (${date}): "${snippet}"\n\n${link}`;
    } else {
        return `📢 New BigQuery ${category} (${date}):\n\n"${snippet}"\n\nRead details: ${link}\n#GCP #BigQuery`;
    }
}

// Update Character Counter styling
function updateCharCount(length) {
    elements.charCount.textContent = `${length} / 280`;
    
    // Clear styles
    elements.charCount.className = 'char-count';
    elements.btnPostTweet.disabled = false;
    
    if (length > 280) {
        elements.charCount.classList.add('danger');
        elements.btnPostTweet.disabled = true; // Disable if over limit
    } else if (length > 250) {
        elements.charCount.classList.add('warning');
    }
}
