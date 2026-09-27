import {
  ChevronLeft,
  ChevronRight,
  Edit3,
  Heart,
  ImagePlus,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useConfirm } from "../context/ConfirmContext";
import "./community-memories.css";
import "./community-date-picker.css";
import "./community-memories-feedback.css";

export const memoryFallback = [
  {
    id: "sample-1",
    authorName: "Minh Anh",
    title: "Chiếc bàn cạnh cửa sổ năm ấy",
    content:
      "Ngày còn là sinh viên, chúng mình thường hẹn nhau sau giờ học ở một góc nhỏ gần cửa sổ. Có hôm chỉ gọi một ly cà phê rồi ngồi đến khi trời tối, kể hết chuyện bài vở, chuyện tương lai và những điều chưa dám nói. Nhiều năm trôi qua, mùi cà phê phin vẫn khiến mình nhớ những buổi chiều ấy — rất bình thường mà cũng rất đẹp.",
    createdAt: "2025-05-16T10:00:00Z",
    likes: 24,
  },
  {
    id: "sample-2",
    authorName: "Thảo Vy",
    title: "Một lời hẹn sau mùa thi",
    content:
      "Mùa thi năm cuối, cả nhóm gần như sống cùng deadline. Đến ngày nộp bài, chúng mình hẹn nhau ở Năm Tháng, không ai mang laptop nữa, chỉ mang những câu chuyện đã để dành quá lâu. Ly nước hôm ấy có vị ngọt hơn thường ngày, có lẽ vì ai cũng biết một chặng đường đã khép lại và tình bạn thì vẫn còn ở đó.",
    createdAt: "2025-06-04T10:00:00Z",
    likes: 18,
  },
  {
    id: "sample-3",
    authorName: "Quang Huy",
    title: "Bản nhạc nghe chưa hết",
    content:
      "Có một buổi chiều mưa, quán bật đúng bài hát chúng mình từng nghe năm nhất. Cả nhóm ngồi im một lúc lâu, rồi một đứa bất chợt nói: hóa ra thời gian trôi nhanh thật. Không ai đáp, chỉ cùng nâng ly lên. Có những lời tạm biệt không cần nói ra, vì kỷ niệm đã tự ở lại.",
    createdAt: "2025-07-22T10:00:00Z",
    likes: 31,
  },
  {
    id: "sample-4",
    authorName: "Khánh Linh",
    title: "Ngày tốt nghiệp, chúng mình vẫn hẹn nhau",
    content:
      "Sau lễ tốt nghiệp, áo cử nhân được gấp vội trong balo, chúng mình ghé quán như một thói quen. Không còn những bài kiểm tra ngày mai, không còn chuyện xin gia hạn deadline. Nhưng chiếc bàn cũ, câu chào quen và những ly nước vẫn khiến tất cả thấy mình như chưa hề rời xa những năm tháng sinh viên.",
    createdAt: "2025-08-09T10:00:00Z",
    likes: 42,
  },
];
export const memoryDate = (
  value,
  language = localStorage.getItem("nam-thang-language") || "vi",
) =>
  value
    ? new Intl.DateTimeFormat(language === "en" ? "en-GB" : "vi-VN", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      }).format(new Date(value))
    : language === "en"
      ? "Just posted"
      : "Vừa mới đăng";
const formatTypedDate = (value) => {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  if (!digits) return "";

  // Chỉ cho phép ngày 01–31. Số đầu chỉ có thể là 0–3.
  const firstDay = digits[0];
  if (!/[0-3]/.test(firstDay)) return "";
  if (digits.length === 1) return firstDay;
  const dayNumber = Number(digits.slice(0, 2));
  if (dayNumber < 1 || dayNumber > 31) return firstDay;
  const day = digits.slice(0, 2);

  if (digits.length === 2) return `${day}/`;
  const firstMonth = digits[2];
  if (!/[01]/.test(firstMonth)) return `${day}/`;
  if (digits.length === 3) return `${day}/${firstMonth}`;
  const monthNumber = Number(digits.slice(2, 4));
  if (monthNumber < 1 || monthNumber > 12) return `${day}/${firstMonth}`;
  const month = digits.slice(2, 4);

  if (digits.length === 4) return `${day}/${month}/`;
  return `${day}/${month}/${digits.slice(4, 8)}`;
};
const typedDate = (value) => {
  const match = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return "";
  const [, day, month, year] = match;
  const date = new Date(
    `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}T00:00:00`,
  );
  return !Number.isNaN(date.getTime()) &&
    date.getDate() === Number(day) &&
    date.getMonth() + 1 === Number(month)
    ? `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`
    : "";
};
const emptyForm = { title: "", content: "", imageUrl: "" };
const memoryTranslations = {
  "sample-1": { title: "That table by the window", content: "Back in our student days, we would meet after class at a small table by the window. Sometimes we ordered just one coffee and stayed until dark, sharing stories about classes, the future and things we had not yet dared to say. Years later, the scent of phin coffee still brings those afternoons back — simple, and beautiful." },
  "sample-2": { title: "A promise after exam season", content: "During our final exams, the whole group practically lived with deadlines. On submission day, we met at Năm Tháng with no laptops — only the stories we had saved for too long. The drinks tasted sweeter than usual, perhaps because we all knew one chapter was ending while our friendship remained." },
  "sample-3": { title: "The song we never finished", content: "One rainy afternoon, the café played the song we used to listen to in our first year. We sat quietly for a while, then someone said that time really does pass quickly. No one answered; we simply raised our cups. Some goodbyes need no words, because the memories have already stayed." },
  "sample-4": { title: "After graduation, we still meet here", content: "After graduation, our gowns were folded hurriedly into backpacks and we stopped by the café out of habit. There were no exams waiting tomorrow and no requests for deadline extensions. Yet the familiar table, the familiar greeting and our drinks still made us feel as if we had never left our student days behind." },
};
const localizeMemory = (memory, language) => language === "en" && memoryTranslations[memory.id] ? { ...memory, ...memoryTranslations[memory.id] } : memory;

export default function CommunityMemories() {
  const { user } = useAuth();
  const { push } = useToast();
  const confirm = useConfirm();
  const [memories, setMemories] = useState(memoryFallback);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [query, setQuery] = useState("");
  const [date, setDate] = useState("");
  const [period, setPeriod] = useState("all");
  const [index, setIndex] = useState(0);
  const [language, setLanguage] = useState(
    () => localStorage.getItem("nam-thang-language") || "vi",
  );
  const load = () =>
    api
      .get("/customer-memories")
      .then((items) => setMemories(items.length ? items : memoryFallback))
      .catch(() => {});
  useEffect(() => {
    load();
  }, []);
  useEffect(() => {
    const onLanguageChange = (event) => setLanguage(event.detail);
    window.addEventListener("namthang-language-change", onLanguageChange);
    return () =>
      window.removeEventListener("namthang-language-change", onLanguageChange);
  }, []);
  const displayed = useMemo(() => {
    const selected = typedDate(date);
    const start = new Date();
    if (period === "week") start.setDate(start.getDate() - 7);
    if (period === "month") start.setMonth(start.getMonth() - 1);
    if (period === "year") start.setFullYear(start.getFullYear() - 1);
    return memories
      .filter(
        (memory) =>
          `${memory.authorName} ${memory.title} ${memory.content}`
            .toLocaleLowerCase("vi")
            .includes(query.toLocaleLowerCase("vi")) &&
          (!date || (selected && memory.createdAt?.slice(0, 10) === selected)) &&
          (period === "all" || new Date(memory.createdAt) >= start),
      )
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [memories, query, date, period]);
  useEffect(() => {
    setIndex(0);
  }, [query, date, period]);
  const visible = Array.from(
    { length: Math.min(2, displayed.length) },
    (_, offset) => displayed[(index + offset) % displayed.length],
  );
  const move = (direction) =>
    setIndex((current) =>
      displayed.length
        ? (current + direction + displayed.length) % displayed.length
        : 0,
    );
  const chooseImage = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 1000000) {
      push("Ảnh tối đa 1MB để đăng nhanh hơn", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = () =>
      setForm((current) => ({ ...current, imageUrl: String(reader.result) }));
    reader.readAsDataURL(file);
  };
  const submit = async (event) => {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      if (editing) await api.patch(`/customer-memories/${editing}`, form);
      else await api.post("/customer-memories", form);
      setForm(emptyForm);
      setEditing(null);
      setFormOpen(false);
      load();
      push(
        editing ? "Đã gửi bản chỉnh sửa để quán duyệt lại" : "Đã gửi kỷ niệm. Quán sẽ duyệt trước khi hiển thị.",
        "success",
      );
    } catch (error) {
      push(error.message || "Không thể lưu kỷ niệm", "error");
    } finally {
      setSubmitting(false);
    }
  };
  const edit = (memory) => {
    setEditing(memory.id);
    setForm({
      title: memory.title,
      content: memory.content,
      imageUrl: memory.imageUrl || "",
    });
    setFormOpen(true);
  };
  const remove = async (id) => {
    if (!(await confirm({ message: "Xoá kỷ niệm này?", tone: "danger", confirmLabel: "Xoá" }))) return;
    try {
      await api.del(`/customer-memories/${id}`);
      load();
      push("Đã xoá kỷ niệm", "success");
    } catch (error) {
      push(error.message || "Không thể xoá kỷ niệm", "error");
    }
  };
  const like = async (memory) => {
    if (!user) {
      push("Hãy đăng nhập để gửi yêu thích", "error");
      return;
    }
    if (String(memory.id).startsWith("sample")) {
      setMemories((items) =>
        items.map((item) =>
          item.id === memory.id
            ? { ...item, likes: (item.likes || 0) + 1 }
            : item,
        ),
      );
      return;
    }
    try {
      const result = await api.post(`/customer-memories/${memory.id}/like`);
      setMemories((items) =>
        items.map((item) => (item.id === memory.id ? result : item)),
      );
    } catch (error) {
      push(error.message || "Không thể gửi yêu thích", "error");
    }
  };
  const openForm = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormOpen(true);
  };
  const canSubmitMemory = ["CUSTOMER", "MANAGER", "OWNER"].includes(user?.role);
  return (
    <section className="community-memories">
      <div className="community-hero">
        <img
          src="https://images.unsplash.com/photo-1494438639946-1ebd1d20bf85?auto=format&fit=crop&w=1500&q=86"
          alt={language === "en" ? "Student-day memories" : "Những kỷ niệm tuổi sinh viên"}
        />
        <div>
          <span>{language === "en" ? "STORIES THAT STAY" : "NHỮNG LỜI KỂ CÒN Ở LẠI"}</span>
          <h2>
            {language === "en" ? "Some days have passed," : "Có những ngày đã qua,"}
            <br />
            {language === "en" ? "but never truly left." : "nhưng không hề rời xa."}
          </h2>
          <p>
            {language === "en"
              ? "Save an afternoon, a friend or an exam season — so when you read it again, your heart still feels as warm as the first time you sat together."
              : "Hãy cất lại một buổi chiều, một người bạn, một mùa thi — để sau này, khi đọc lại, lòng mình vẫn ấm như lần đầu ngồi cạnh nhau."}
          </p>
        </div>
      </div>
      <div className="community-heading">
        <div>
          <span>{language === "en" ? "MEMORIES FROM OUR GUESTS" : "KỶ NIỆM TỪ KHÁCH HÀNG"}</span>
          <h2>{language === "en" ? "Moments worth retelling" : "Những năm tháng được kể lại"}</h2>
        </div>
        {canSubmitMemory ? (
          <button onClick={openForm}>
            <Plus size={16} /> {language === "en" ? "Write a memory" : "Viết kỷ niệm"}
          </button>
        ) : user ? (
          <span className="memory-role-note">
            {language === "en"
              ? "Only customer accounts can share memories"
              : "Chỉ khách hàng, quản lý và chủ quán có thể chia sẻ kỷ niệm"}
          </span>
        ) : (
          <Link to="/dang-nhap">{language === "en" ? "Sign in to share →" : "Đăng nhập để chia sẻ →"}</Link>
        )}
      </div>
      {formOpen && (
        <form
          className={`memory-form${submitting ? " is-submitting" : ""}`}
          onSubmit={submit}
          aria-busy={submitting}
        >
          <div>
            <b>{editing ? "Chỉnh sửa kỷ niệm" : "Viết một kỷ niệm mới"}</b>
            <button
              type="button"
              aria-label="Đóng"
              onClick={() => setFormOpen(false)}
              disabled={submitting}
            >
              <X size={17} />
            </button>
          </div>
          <span className="clearable-wrap"><input
            required
            maxLength="120"
            placeholder="Một tiêu đề gợi nhớ…"
            value={form.title}
            onChange={(e) =>
              setForm((current) => ({ ...current, title: e.target.value }))
            }
          />{form.title && (
  <button type="button" className="input-clear-btn" onClick={() => setForm((current) => ({ ...current, title: '' }))} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</span>
          <span className="clearable-wrap clearable-wrap-top"><textarea
            required
            maxLength="4000"
            rows="5"
            placeholder="Kể về một buổi gặp, một mùa thi hay một chiếc bàn bạn vẫn nhớ…"
            value={form.content}
            onChange={(e) =>
              setForm((current) => ({ ...current, content: e.target.value }))
            }
          />{form.content && (
  <button type="button" className="input-clear-btn" onClick={() => setForm((current) => ({ ...current, content: '' }))} aria-label="Xóa" tabIndex={-1}>
    <X size={13} />
  </button>
)}</span>
          <label className="memory-upload">
            <ImagePlus size={16} /> Thêm ảnh cho câu chuyện
            <input type="file" accept="image/*" onChange={chooseImage} />
          </label>
          {form.imageUrl && (
            <img
              className="memory-preview"
              src={form.imageUrl}
              alt="Ảnh xem trước"
            />
          )}
          <button className="memory-submit" disabled={submitting}>
            {submitting
              ? editing
                ? "Đang lưu thay đổi…"
                : "Đang gửi kỷ niệm…"
              : editing
                ? "Lưu thay đổi"
                : "Đăng kỷ niệm"}
          </button>
          {submitting && (
            <div className="memory-submit-loading" role="status">
              <span className="memory-spinner" aria-hidden="true" />
              {editing ? "Đang lưu thay đổi…" : "Đang gửi kỷ niệm…"}
            </div>
          )}
        </form>
      )}
      <div className="memory-tools">
        <label>
          <Search size={16} />
          <input
            placeholder={language === "en" ? "Search by name or title…" : "Tìm theo tên, tiêu đề…"}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button
              className="memory-clear"
              type="button"
              aria-label={language === "en" ? "Clear search" : "Xóa tìm kiếm"}
              onClick={() => setQuery("")}
            >
              <X size={15} />
            </button>
          )}
        </label>
        <label className="memory-date">
          {!date && <span className="memory-date-hint">{language === "en" ? "Choose a date to filter" : "Chọn ngày để lọc"}</span>}
          <input
            type={language === "en" ? "text" : "date"}
            value={language === "en" ? date : typedDate(date)}
            placeholder={language === "en" ? "DD/MM/YYYY" : undefined}
            inputMode={language === "en" ? "numeric" : undefined}
            aria-label={language === "en" ? "Choose a date" : "Chọn ngày từ lịch"}
            onChange={(e) => {
              if (language === "en") {
                setDate(formatTypedDate(e.target.value));
                return;
              }
              const [year, month, day] = e.target.value.split("-");
              setDate(e.target.value ? `${day}/${month}/${year}` : "");
            }}
          />
          {date && (
            <button
              className="memory-clear"
              type="button"
              aria-label={language === "en" ? "Clear date" : "Xóa ngày"}
              onClick={() => setDate("")}
            >
              <X size={15} />
            </button>
          )}
        </label>
        <select value={period} onChange={(e) => setPeriod(e.target.value)}>
          <option value="all">
            {language === "en" ? "All time" : "Tất cả thời gian"}
          </option>
          <option value="week">
            {language === "en" ? "This week" : "Tuần này"}
          </option>
          <option value="month">
            {language === "en" ? "This month" : "Tháng này"}
          </option>
          <option value="year">
            {language === "en" ? "This year" : "Năm nay"}
          </option>
        </select>
      </div>
      {displayed.length ? (
        <div className="memory-carousel">
          <div className="memory-grid">
            {visible.map((memory) => {
              const localizedMemory = localizeMemory(memory, language);
              const isOwner =
                user &&
                String(user.id) === String(memory.authorId);
              const edited =
                memory.updatedAt &&
                memory.createdAt &&
                new Date(memory.updatedAt).getTime() -
                  new Date(memory.createdAt).getTime() >
                  1000;
              return (
                <article key={memory.id}>
                  {memory.imageUrl && (
                    <img
                      className="memory-image"
                      src={memory.imageUrl}
                      alt=""
                    />
                  )}
                  <button className="like-button" onClick={() => like(memory)}>
                    <Heart size={17} /> <span>{memory.likes || 0}</span>
                  </button>
                  <small>{memory.authorName}</small>
                  <h3>{localizedMemory.title}</h3>
                  <time>
                    {language === "en" ? "Posted " : "Đăng ngày "}
                    {memoryDate(memory.createdAt, language)}
                    {edited
                      ? ` · ${language === "en" ? "Edited " : "Chỉnh sửa "}${memoryDate(memory.updatedAt, language)}`
                      : ""}
                  </time>
                  <p>{localizedMemory.content}</p>
                  <Link
                    className="memory-read"
                    to={`/ky-niem/${memory.id}`}
                    state={{ memory }}
                  >
                    {language === "en" ? "Read the story →" : "Đọc câu chuyện →"}
                  </Link>
                  {isOwner && (
                    <div className="memory-actions">
                      <button onClick={() => edit(memory)}>
                        <Edit3 size={14} /> Sửa
                      </button>
                      <button onClick={() => remove(memory.id)}>
                        <Trash2 size={14} /> Xoá
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
          {displayed.length > 2 && (
            <>
              <button
                className="memory-arrow memory-prev"
                aria-label={language === "en" ? "Previous memory" : "Kỷ niệm trước"}
                onClick={() => move(-1)}
              >
                <ChevronLeft size={20} />
              </button>
              <button
                className="memory-arrow memory-next"
                aria-label={language === "en" ? "Next memory" : "Kỷ niệm tiếp theo"}
                onClick={() => move(1)}
              >
                <ChevronRight size={20} />
              </button>
            </>
          )}
        </div>
      ) : (
        <p className="memory-empty">{language === "en" ? "No matching memories found." : "Chưa tìm thấy kỷ niệm phù hợp."}</p>
      )}
      <p className="community-note">
        {language === "en" ? "Guest memories are shown separately from Năm Tháng’s official stories." : "Kỷ niệm của khách hàng được hiển thị riêng với các câu chuyện chính thức của Năm Tháng."}
      </p>
    </section>
  );
}
