import { Link } from 'react-router-dom';
import { ArrowLeft, Coffee, Heart, Sparkles } from 'lucide-react';
import './nam-thang-story.css';

export default function NamThangStory() {
  return (
    <article className="story-page">
      <Link to="/" className="story-back"><ArrowLeft size={17} /> Trở về trang chủ</Link>
      <header className="story-hero">
        <img src="https://images.unsplash.com/photo-1442512595331-e89e73853f31?auto=format&fit=crop&w=1800&q=88" alt="Không gian cà phê ấm áp" />
        <div><span>CÂU CHUYỆN NĂM THÁNG</span><h1>Giữ lại một góc nhỏ<br />cho những điều đáng nhớ.</h1><p>Mỗi cuộc gặp gỡ đều xứng đáng có một nơi để bắt đầu thật chậm rãi.</p></div>
      </header>
      <div className="story-content">
        <p className="story-lead">Năm Tháng bắt đầu từ một mong muốn giản dị: tạo nên một quán cà phê mà bạn có thể ghé vào bất cứ khi nào cần một chiếc bàn quen, một ly nước tử tế và một khoảng thở thật nhẹ.</p>
        <section><div className="story-icon"><Coffee size={20} /></div><div><h2>Từ những buổi học kéo dài</h2><p>Chúng mình từng hiểu cảm giác chạy deadline đến muộn, cần một ổ cắm, một góc đủ yên và mùi cà phê vừa pha để giữ mình tỉnh táo. Vì vậy, từng chiếc bàn ở Năm Tháng được để dành cho những trang vở, chiếc laptop và những ý tưởng chưa kịp gọi tên.</p></div></section>
        <section><div className="story-icon"><Heart size={20} /></div><div><h2>Đến những cuộc trò chuyện không vội</h2><p>Có những cuộc hẹn chẳng cần kế hoạch. Chỉ cần một người bạn, một chiếc ghế đối diện và đủ thời gian để kể nhau nghe về một ngày dài. Chúng mình mong Năm Tháng là nơi những câu chuyện ấy được tiếp tục, không bị gián đoạn.</p></div></section>
        <section><div className="story-icon"><Sparkles size={20} /></div><div><h2>Và những kỷ niệm ở lại lâu hơn</h2><p>Một ly cà phê có thể chỉ kéo dài trong một buổi chiều, nhưng cảm giác được ngồi cạnh những người mình quý lại có thể theo ta rất lâu. Năm Tháng không cố làm mọi thứ thật ồn ào; chúng mình chỉ muốn chuẩn bị thật kỹ để mỗi lần bạn ghé qua đều thấy thân quen.</p></div></section>
      </div>
      <section className="story-memory">
        <img src="https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=1200&q=85" alt="Một góc bàn cà phê đầy kỷ niệm" />
        <div>
          <span>MỘT BUỔI CHIỀU Ở NĂM THÁNG</span>
          <h2>Những điều nhỏ bé<br />mà ta nhớ thật lâu.</h2>
          <p>Chiều xuống rất chậm phía ngoài khung cửa. Nắng đi qua mặt bàn gỗ, để lại một vệt vàng mỏng cạnh cuốn sổ còn mở dang. Ở chiếc bàn bên cạnh, có người vừa khép máy tính sau một ngày dài; ở góc xa hơn, hai người bạn vẫn đang cười vì một câu chuyện chẳng biết đã kể đến lần thứ bao nhiêu. Tiếng đá khẽ chạm thành ly, mùi cà phê thoảng lên dịu dàng, và cả căn phòng bỗng trở nên yên ả như thể thời gian cũng muốn ngồi lại thêm một lúc.</p>
          <p>Có lẽ ký ức không được tạo nên bởi những điều thật lớn lao. Nó nằm trong chiếc ghế bạn vẫn hay chọn, trong lời dặn “ít đá thôi nhé”, trong buổi hẹn tưởng vội mà kéo dài đến khi trời đã tối. Nó là khoảnh khắc người đối diện lắng nghe bạn nói về một dự định còn ngổn ngang; là khi bạn nhận ra mình đã hoàn thành một việc khó, chỉ với một ly nước bên cạnh và chút kiên nhẫn còn sót lại.</p>
          <p>Năm Tháng mong được giữ hộ những khoảnh khắc như thế. Không cần phải thật đặc biệt, không cần phải có lý do để ghé qua. Chỉ cần một ngày bạn muốn tìm lại nhịp thở của mình, một chiếc bàn gần cửa sổ và một góc nhỏ đủ thân quen. Rồi mai này, khi nhớ về những năm tháng đã đi qua, biết đâu bạn sẽ nhớ cả mùi cà phê trong chiều hôm ấy — và mỉm cười vì mình đã từng có một nơi để dừng lại.</p>
          <small>Hẹn bạn ở một chiếc bàn gần cửa sổ.</small>
        </div>
      </section>
    </article>
  );
}
