from flask import Flask, render_template, jsonify, request
import feedparser
import re
import html
import time
import requests

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

# In-memory cache
cache = {
    "updates": [],
    "last_fetched": 0
}
CACHE_DURATION_SECS = 600  # 10 minutes

def fetch_and_parse_feed(force=False):
    current_time = time.time()
    # Return cache if valid and not forced
    if not force and cache["updates"] and (current_time - cache["last_fetched"] < CACHE_DURATION_SECS):
        return cache["updates"]
        
    try:
        # Fetch using requests to enforce a timeout (e.g., 10 seconds)
        response = requests.get(FEED_URL, timeout=10)
        response.raise_for_status()
        
        # Parse xml with feedparser
        feed = feedparser.parse(response.text)
        parsed_updates = []
        
        for idx, entry in enumerate(feed.entries):
            date = entry.get('title', 'Unknown Date')
            link = entry.get('link', 'https://cloud.google.com/bigquery/docs/release-notes')
            updated = entry.get('updated', '')
            
            content_list = entry.get('content')
            if not content_list:
                content_val = entry.get('summary', '')
            else:
                content_val = content_list[0].get('value', '')
                
            # Parse content sections using <h3> split
            if re.search(r'<h3[^>]*>', content_val, re.IGNORECASE):
                parts = re.split(r'<h3[^>]*>(.*?)</h3>', content_val, flags=re.IGNORECASE | re.DOTALL)
                
                # The first part is text before the first <h3> (usually empty)
                # Remaining parts alternate: [category, section_html, category, section_html, ...]
                for i in range(1, len(parts), 2):
                    category = parts[i].strip()
                    section_html = parts[i+1].strip() if i+1 < len(parts) else ""
                    
                    # Strip html tags to get a clean text representation
                    plain_text = html.unescape(re.sub(r'<[^>]+>', '', section_html))
                    plain_text = re.sub(r'\s+', ' ', plain_text).strip()
                    
                    # Generate a unique ID for selection in client
                    update_id = f"up-{idx}-{i}"
                    
                    parsed_updates.append({
                        "id": update_id,
                        "date": date,
                        "updated": updated,
                        "link": link,
                        "category": category,
                        "html_content": section_html,
                        "plain_text": plain_text
                    })
            else:
                # No <h3> tags, parse whole content as single update
                plain_text = html.unescape(re.sub(r'<[^>]+>', '', content_val))
                plain_text = re.sub(r'\s+', ' ', plain_text).strip()
                update_id = f"up-{idx}-0"
                parsed_updates.append({
                    "id": update_id,
                    "date": date,
                    "updated": updated,
                    "link": link,
                    "category": "Update",
                    "html_content": content_val,
                    "plain_text": plain_text
                })
                
        # Update cache
        cache["updates"] = parsed_updates
        cache["last_fetched"] = current_time
        return parsed_updates
        
    except Exception as e:
        print(f"Error fetching or parsing feed: {e}")
        # If fetch fails but we have stale cache, return stale cache as backup
        if cache["updates"]:
            return cache["updates"]
        raise e

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/updates')
def get_updates():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    try:
        updates = fetch_and_parse_feed(force=force_refresh)
        return jsonify({
            "status": "success",
            "count": len(updates),
            "last_fetched": cache["last_fetched"],
            "updates": updates
        })
    except Exception as e:
        return jsonify({
            "status": "error",
            "message": str(e)
        }), 500

if __name__ == '__main__':
    app.run(debug=True, port=5000)
