"""Automated SEO tutorial generator for CADFlow Suite.

Uses the current Google GenAI Python SDK (`google-genai >= 3.5.0`) and the
Interactions API with `gemini-4-hydrogen` (upgraded from legacy/deprecated
`gemini-2.5-*` models).
"""

import datetime
import json
import os
from pathlib import Path
from google import genai

SITE_ROOT = Path(__file__).resolve().parent.parent
TOPICS_FILE = SITE_ROOT / "seo-bot" / "topics.json"
POSTS_DIR = SITE_ROOT / "content" / "posts"

LITE_URL = os.environ.get(
    "CADFLOW_LITE_URL",
    "https://buy.polar.sh/polar_cl_ZmYEsLtUdXD0iG3YfTDSZEliBLfMzi7gvAoh91e3Gvt",
)
PRO_URL = os.environ.get(
    "CADFLOW_PRO_URL",
    "https://buy.polar.sh/polar_cl_ZrtT6HfT7lacoJzq0ZcwlAwER8efMrDjo4kCJ3gnXCZ",
)
GEMINI_MODEL = os.environ.get("CADFLOW_GEMINI_MODEL", "gemini-4-hydrogen")

SYSTEM_INSTRUCTION = (
    "You are a senior CAD/BIM automation engineer writing practical, accurate "
    "English tutorials for AutoCAD 2021-2026 professionals. Never use generic "
    "AI filler openings. Keep paragraphs under 3 sentences and cite real "
    "AutoCAD commands accurately."
)


def build_prompt(topic: dict) -> str:
    return f"""
Target SEO Keyword: {topic["keyword"]}
Core Pain Point: {topic["pain_point"]}
Related Plugin Feature: {topic["cadflow_feature"]}

Write a clear, concise, technically accurate Markdown tutorial (800-1,100 words) WITHOUT YAML frontmatter.
Follow this exact structure:
1. Direct intro (2-3 sentences): acknowledge the exact bottleneck and summarize the two approaches (manual native AutoCAD vs. automated).
2. ## Method 1: The Manual Way in Native AutoCAD
   - Give real, accurate AutoCAD commands (e.g., PURGE, -PURGE, AUDIT, OVERKILL, SCRIPT, DATALINK, LAYTRANS, PUBLISH).
   - Provide numbered steps and explain the exact limitations when scaling to 20+ drawings.
3. ## Method 2: Automate It in Seconds with CADFlow Suite
   - Explain how `{topic["cadflow_feature"]}` removes the manual steps cleanly inside AutoCAD 2021-2026.
   - Clearly distinguish what the free Lite Edition covers vs. what CADFlow Pro automates in batch.
4. ## Common Pitfalls to Avoid
   - 3 concise bullet points with genuine AutoCAD troubleshooting advice (e.g., Xrefs, locked layers, DWG version compatibility, proxy objects).

Rules:
- Include the exact target keyword naturally in the intro and in one H2 or H3 heading.
- Output clean Markdown only (no wrapping code fences around the whole article).
""".strip()


def main() -> None:
    topics = json.loads(TOPICS_FILE.read_text(encoding="utf-8"))
    next_topic = next((t for t in topics if t.get("status") == "pending"), None)

    if not next_topic:
        print("No pending topics left in topics.json.")
        return

    # Client reads GEMINI_API_KEY from environment automatically
    client = genai.Client()
    interaction = client.interactions.create(
        model=GEMINI_MODEL,
        system_instruction=SYSTEM_INSTRUCTION,
        input=build_prompt(next_topic),
        store=False,
    )

    body = (interaction.output_text or "").strip()
    if not body:
        raise RuntimeError("Gemini API returned empty output_text.")

    today = datetime.date.today().isoformat()
    title = next_topic["keyword"].strip().capitalize()

    cta_block = f"""
---

### Ready to Skip the Repetitive Clicks?

* **Try Free (Lite Edition):** Handle single drawings immediately with zero setup — [Download CADFlow Lite ($0)]({LITE_URL})
* **Go Batch (Pro Edition):** Process entire project folders in one click — [Get CADFlow Pro ($39 one-time)]({PRO_URL})
""".strip()

    frontmatter = f"""---
title: "{title}"
date: {today}
slug: "{next_topic["slug"]}"
description: "{next_topic["pain_point"]}"
tags: ["AutoCAD", "CAD Automation", "Productivity"]
draft: false
---
"""

    POSTS_DIR.mkdir(parents=True, exist_ok=True)
    output_file = POSTS_DIR / f"{next_topic['slug']}.md"
    output_file.write_text(f"{frontmatter}\n{body}\n\n{cta_block}\n", encoding="utf-8")

    next_topic["status"] = "drafted"
    next_topic["drafted_date"] = today
    TOPICS_FILE.write_text(json.dumps(topics, indent=2) + "\n", encoding="utf-8")
    print(f"Generated SEO tutorial draft: {output_file}")


if __name__ == "__main__":
    main()
