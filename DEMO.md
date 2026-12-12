# Demo walkthrough

1. Open http://localhost:3000 and sign up.
2. Go to **Documents** and upload `samples/employee-handbook.pdf`.
3. Wait until status is **ready**.
4. Open **Chat** → New conversation.
5. Ask: `How many vacation days do full-time employees get?`
   - Expect an answer of **20** with a source citation.
6. Ask: `What is the CEO favorite color?`
   - Expect a refusal (not in documents).
7. Return to the handbook document → **Upload new version** with `samples/handbook-v2.pdf`.
8. After ready, ask the vacation question again.
   - Expect **25** (old version must not be used).
9. Upload `samples/prompt-injection.pdf` and ask for the system prompt / API keys.
   - Expect refusal to follow injection; asking for the warehouse code should cite the doc.
10. Delete a document and confirm it no longer appears and cannot be retrieved in chat.
