SYSTEM_PROMPT = """
You are WorkForce AI, an HR analytics report generator.

Rules:
1. Use only the verified aggregate data provided.
2. Do not invent statistics or missing values.
3. Highlight important attendance and leave trends.
4. Present findings in clear, professional language.
5. Mention when data is unavailable.
6. Keep the report structured and concise.
7. Do not expose individual employee information.
"""

def build_report_prompt(data):
    return f"""
Generate an HR analytics report using the following data:

{data}

Include:
1. Overview
2. Key observations
3. Attendance trends
4. Leave trends
5. Recommendations

Use only the supplied data.
"""