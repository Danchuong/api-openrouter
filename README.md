# OpenRouter Chat Demo

Chat UI tối giản để test model trên OpenRouter theo kiểu chatbot, với:

- Backend Node thuần giữ `OPENROUTER_API_KEY` trong server.
- Frontend web đơn giản để chat trong một phiên.
- Streaming phản hồi theo thời gian thực kiểu chatbot.
- Model được đọc từ `.env`, nên bạn có thể đổi sau mà không phải sửa code UI.

## Cách dùng

1. Tạo file `.env` từ `.env.example`.
2. Điền:
   - `OPENROUTER_API_KEY`
   - `OPENROUTER_MODEL`
3. Chạy:

```bash
node server.js
```

4. Mở `http://localhost:3000`

## Biến môi trường

```env
OPENROUTER_API_KEY=your_openrouter_api_key_here
OPENROUTER_MODEL=meta-llama/llama-3.3-8b-instruct:free
PORT=3000
OPENROUTER_SITE_URL=http://localhost:3000
OPENROUTER_SITE_NAME=OpenRouter Chat Demo
```

## Ghi chú

- Nếu muốn đổi model, chỉ cần sửa `OPENROUTER_MODEL` trong `.env`.
- UI hiện giữ lịch sử chat ở phía client cho một phiên mở tab.
- Câu trả lời của assistant được stream dần từ backend về frontend.
- Project không dùng dependency ngoài, nên không cần `npm install`.
