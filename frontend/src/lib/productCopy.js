const descriptions = {
  'Cà phê sữa đá': 'Cà phê phin được chậm rãi đánh thức bằng những giọt đậm hương, hòa quyện cùng vị sữa đặc dịu ngọt và lớp đá mát lạnh. Một lựa chọn vừa đủ mạnh mẽ để đồng hành cùng những buổi chạy deadline thật dài.',
  'Bạc xỉu': 'Một khoảng lặng ngọt ngào giữa ngày bận rộn, nơi vị sữa béo dịu ôm lấy chút cà phê phin thơm nồng. Êm, nhẹ và dễ uống như một cuộc trò chuyện không vội.',
  'Matcha Latte': 'Lớp matcha xanh mướt mang vị chát thanh tao, chậm rãi quyện cùng sữa tươi mềm mịn. Một ngụm dịu dàng, tươi mới và vừa đủ để làm ngày dài trở nên cân bằng hơn.',
  'Trà đào cam sả': 'Hương trà trong trẻo gặp vị đào chín ngọt lành, điểm thêm lát cam tươi và mùi sả thoang thoảng. Ly trà mát lành như một làn gió nhỏ, đánh thức mọi giác quan.',
  'Trà sữa trân châu': 'Nền trà thơm ấm hòa cùng sữa béo dịu, nâng niu bởi những hạt trân châu đen dẻo mềm. Một thức quà quen thuộc, ngọt vừa đủ để cuộc gặp gỡ thêm rộn ràng.',
  'Nước cam ép': 'Những trái cam tươi được ép ngay để giữ trọn sắc vàng rực rỡ và vị chua ngọt tự nhiên. Một ngụm thanh mát, đầy sức sống cho những chiều cần được nạp lại năng lượng.',
  'Sinh tố xoài': 'Xoài chín vàng óng được xay cùng sữa tươi thành lớp sinh tố sánh mịn, thơm lừng. Vị ngọt dịu nhiệt đới tan chậm nơi đầu lưỡi, mát lành và đầy niềm vui.',
  'Bánh croissant bơ': 'Từng lớp vỏ croissant vàng giòn, thơm nức mùi bơ và mềm nhẹ ở phần ruột. Một chiếc bánh nhỏ vừa vặn cho buổi sáng thong thả hay những giờ giải lao bên ly cà phê.',
  'Bánh flan caramel': 'Lớp flan mềm mượt, béo thơm tan nhẹ cùng caramel ngọt sâu quyện chút đắng tinh tế. Một món tráng miệng giản dị nhưng đủ khiến buổi gặp gỡ lưu luyến hơn.',
};

export function productDescription(product = {}) {
  return descriptions[product.name] || product.description || 'Một món được chuẩn bị cẩn thận tại Năm Tháng Coffee.';
}
