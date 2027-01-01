'use client';
import CourseReviews from '../course-reviews';
import { enterRoom } from '../../student/client';
import { useState, useEffect, useRef, type CSSProperties } from 'react';
import { Header } from '../../home/header';
import { Footer } from '../../home/footer';
import { Panel } from '../../home/panel';
import { policies } from '../../home/policies';
import { StudentDialog } from '../../student/dialog';
import { type Account, request } from '../../student/client';
import type { Card } from '../catalog';
import { icon as i } from './detail-icons';
import '../../student/student.css';
import './detail.css';
import {SalePrice,useOffers} from '../offers';

type Course = Omit<Card, '_count'> & {
  lessions: { id: string; title: string; position: number }[];
  overview: {
    durationMinutes?: number;
    goals?: string[];
    includes?: string[];
    chapters?: { title: string; lessonCount: number }[];
    faq?: { question: string; answer: string }[];
    trial?: {
      title: string;
      question: string;
      answers: string[];
      correctIndex: number;
      explanation: string;
    };
  };
};
function outline(c: Course) {
  let offset = 0;
  const sections = (c.overview.chapters ?? [])
    .map((ch) => {
      const lessons = c.lessions.slice(offset, offset + ch.lessonCount);
      offset += ch.lessonCount;
      return { title: ch.title, lessons };
    })
    .filter((s) => s.lessons.length);
  if (offset < c.lessions.length)
    sections.push({
      title: offset ? 'Bài học bổ sung' : 'Danh sách bài học',
      lessons: c.lessions.slice(offset),
    });
  return sections;
}
export default function Detail({ course: c }: { course: Course }) {
  const offer=useOffers().get(c.id);
  const [user, setUser] = useState<Account | null>(null),
    [access, allow] = useState(false),
    [loading, load] = useState(true),
    [busy, setBusy] = useState(false),
    [error, warn] = useState(''),
    [panel, setPanel] = useState(''),
    [trialMode, setMode] = useState(false),
    [answer, choose] = useState(-1),
    [active, setActive] = useState('overview'),
    [expanded, expand] = useState([0]);
  const elapsed = useRef(0),
    dialog = useRef<HTMLDialogElement>(null);
  const { trial, goals, includes, faq, durationMinutes } = c.overview,
    sections = outline(c),
    student = !!user?.roles.includes('student');
  const check = async () =>
    allow(
      (await request<{ hasAccess: boolean }>('enrollments/' + c.id + '/access'))
        .hasAccess,
    );
  useEffect(() => {
    let live = true;
    async function init() {
      try {
        const r = await fetch('/api/auth/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
        });
        if (!r.ok) throw Error();
        const u = await r.json();
        if (!live) return;
        setUser(u);
        if (u?.roles.includes('student')) await check();
      } catch {
        if (live)
          warn('Không kiểm tra được tài khoản. Vui lòng tải lại trang.');
      } finally {
        if (live) load(false);
      }
    }
    void init();
    return () => {
      live = false;
    };
  }, [c.id]);
  function open(n: string) {
    if (enterRoom(n)) return;
    if (['login', 'register', 'settings'].includes(n)) location.assign('/' + n);
    else setPanel(n);
  }
  type Quote={amount:number;discount:number;voucherCode?:string;pending?:boolean}
const [voucher,setVoucher]=useState(''),[quote,setQuote]=useState<Quote|null>(null),[voucherError,setVoucherError]=useState(''),[applied,setApplied]=useState('')
async function applyVoucher(code=voucher.trim()){
setBusy(true);setVoucherError('')
try{
const result=await request<{error:string}|Quote>('payments/vnpay/quote','POST',{courseId:c.id,amount:c.price,code:code||undefined})
if('error' in result)setVoucherError(result.error)
else {setQuote(result);setApplied(code)}
}catch{setVoucherError('Không thể kiểm tra giá. Vui lòng thử lại.')}finally{setBusy(false)}
}
  function preview(isTrial: boolean) {
    if(!isTrial&&c.price){setVoucher('');setApplied('');setQuote(null);void applyVoucher('')}
    setMode(isTrial);
    choose(-1);
    dialog.current?.showModal();
  }
  async function enroll() {
    if (busy) return;
    setBusy(true);
    try {
      if(c.price && c.price>0){
 const {url}=await request<{url:string}>('payments/vnpay/checkout','POST',{courseId:c.id,amount:quote?.amount??c.price,code:applied||undefined})
 if(new URL(url).origin!=='https://sandbox.vnpayment.vn')throw Error('Địa chỉ thanh toán không hợp lệ.')
 location.assign(url);return
}
await request('enrollments', 'POST', { courseId: c.id });
      allow(true);
      dialog.current?.close();
    } catch (e) {
      try {
        await check();
      } catch {}
      if(quote){setApplied('');setQuote(null);setVoucherError('Không thể tạo đơn. Hãy kiểm tra lại mã hoặc đơn đang chờ.');return}
      dialog.current?.close();
      warn(e instanceof Error ? e.message : 'Chưa ghi danh được.');
    } finally {
      setBusy(false);
    }
  }
  const title = c.title.match(/^(TOEIC|IELTS)\s+\d+(?:[.,]\d+)?\+?/i)?.[0];
  const img =
    c.cover ||
    (c.exam_type.code === 'TOEIC'
      ? 'office'
      : c.exam_type.code === 'IELTS'
        ? 'listening'
        : 'foundation');
  const price =
    c.price === null
      ? 'Chưa có giá'
      : c.price === 0
        ? 'Miễn phí'
        : c.price.toLocaleString('vi-VN') + ' ₫';
  const benefits = includes?.length
    ? includes
    : ['Học trên máy tính và điện thoại', 'Theo dõi tiến độ từng bài'];
  const questions = faq?.length
    ? faq
    : [
        {
          question: 'Tôi bắt đầu học như thế nào?',
          answer:
            'Đăng nhập bằng tài khoản học viên và xác nhận ghi danh. Sau đó chọn một bài trong mục Nội dung khóa học.',
        },
        {
          question: 'Tôi có thể học tiếp ở đâu?',
          answer: 'Mở trang chủ và chọn khóa học trong mục Khóa học của tôi.',
        },
      ];
  const all = expanded.length === sections.length;
  return (
    <div id={student ? 'student' : undefined}>
      <Header catalog user={user} open={open} />
      <main className="wrap" id="detail">
        <div className="crumb7">
          <a href="/">Trang chủ</a>　›　<a href="/courses">Khóa học</a>　›　
          {title || c.title}
        </div>
        <div className="shell7">
          <div className="main7">
            <div className="intro7 box7">
              <div className="row7">
                <span className="row7 tag7">
                  {i('case', 23)}
                  {c.exam_type.name}
                </span>
                {c.level && (
                  <span className={'row7 level7 l' + c.level}>
                    <svg
                      width="15"
                      height="14"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                    >
                      {['M2 12V9', 'M7 12V6', 'M12 12V2'].map((d, j) => (
                        <path key={d} d={d} opacity={j < c.level! ? 1 : 0.23} />
                      ))}
                    </svg>
                    {['', 'Cơ bản', 'Trung bình', 'Nâng cao'][c.level]}
                  </span>
                )}
              </div>
              <h1>
                {title && title !== c.title ? (
                  <>
                    {title}
                    <br />
                    <span>{c.title.slice(title.length).trim()}</span>
                  </>
                ) : (
                  c.title
                )}
              </h1>
              <p>{c.description}</p>
              <div className="row7 stats7">
                {!!sections.length && (
                  <span className="row7">
                    {i('book')}
                    {sections.length} chương
                  </span>
                )}
                <span className="row7">
                  {i('quiz')}
                  {c.lessions.length} bài học
                </span>
                {durationMinutes && (
                  <span className="row7">
                    {i('clock')}
                    {durationMinutes % 60
                      ? durationMinutes + ' phút'
                      : durationMinutes / 60 + ' giờ'}
                  </span>
                )}
              </div>
            </div>
            <div className="body7">
              <div className="links7">
                {[
                  ['overview', 'Tổng quan'],
                  ['lessons', 'Nội dung khóa học'],
                  ['faq', 'Hỏi đáp'],
                ].map(([id, text]) => (
                  <a
                    key={id}
                    className={active === id ? 'here7' : ''}
                    href={'#' + id}
                    onClick={() => setActive(id)}
                  >
                    {text}
                  </a>
                ))}
              </div>
              <section className="box7" id="overview">
                <h2>
                  {goals?.length ? 'Bạn sẽ học được gì?' : 'Tổng quan khóa học'}
                </h2>
                <div className="goal7">
                  {(goals?.length
                    ? goals
                    : [
                        c.exam_type.name,
                        ...c.skills.map(
                          (x) =>
                            ({
                              listening: 'Nghe',
                              reading: 'Đọc',
                              speaking: 'Nói',
                              writing: 'Viết',
                              grammar: 'Ngữ pháp',
                              vocabulary: 'Từ vựng',
                            })[x] || x,
                        ),
                      ]
                  ).map((text, j) => (
                    <div className="row7" key={j}>
                      {i('check', 21)}
                      {text}
                    </div>
                  ))}
                </div>
              </section>
              <section className="box7" id="lessons">
                <div className="row7 between7">
                  <h2>Nội dung khóa học</h2>
                  {!!sections.length && (
                    <button
                      onClick={() =>
                        expand(all ? [] : sections.map((_, j) => j))
                      }
                    >
                      {all ? 'Thu gọn tất cả' : 'Mở rộng tất cả'}
                    </button>
                  )}
                </div>
                {!sections.length && (
                  <p>Danh sách bài học đang được cập nhật.</p>
                )}
                {sections.map((ch, j) => (
                  <details key={j} open={expanded.includes(j)}>
                    <summary
                      onClick={(e) => {
                        e.preventDefault();
                        expand(
                          expanded.includes(j)
                            ? expanded.filter((n) => n !== j)
                            : [...expanded, j],
                        );
                      }}
                    >
                      <span className="num7">
                        {String(j + 1).padStart(2, '0')}
                      </span>
                      {ch.title}
                      <small>{ch.lessons.length} bài</small>
                      {i('down', 16)}
                    </summary>
                    {ch.lessons.map((l, k) => (
                      <div className="row7 unit7" key={l.id}>
                        {i('book', 16)}
                        {l.title}
                        {access ? (
                          <button
                            onClick={() => open('lesson:' + c.id + ':' + l.id)}
                          >
                            Vào học
                          </button>
                        ) : trial && !j && !k ? (
                          <button onClick={() => preview(true)}>Học thử</button>
                        ) : (
                          i('lock', 15)
                        )}
                      </div>
                    ))}
                  </details>
                ))}
              </section>
              <section id="faq" className="box7">
                <h2>Câu hỏi thường gặp</h2>
                {questions.map((q, j) => (
                  <details key={j}>
                    <summary>
                      {q.question}
                      {i('down')}
                    </summary>
                    <p>{q.answer}</p>
                  </details>
                ))}
              </section>
              <CourseReviews key={c.id} id={c.id} allowed={student && access} />
            </div>
          </div>
          <aside
            className="side7 box7"
            style={
              { '--cover': 'url(/home/' + img + '.webp)' } as CSSProperties
            }
          >
            {trial ? (
              <button className="cover7" onClick={() => preview(true)}>
                {i('play', 40)} Học thử miễn phí
              </button>
            ) : (
              <div className="cover7" />
            )}
            <div className="pay7">
              <div className={'price7 ' + (!c.price ? 'free' : '')}>
                {offer&&!access?<SalePrice offer={offer}/>:price}
              </div>
              <button
                className="cta7"
                disabled={loading || busy || !!(user && !student)}
                onClick={() =>
                  access
                    ? open('course:' + c.id)
                    : student
                      ? preview(false)
                      : open('login')
                }
              >
                {loading
                  ? 'Đang kiểm tra…'
                  : access
                    ? 'Vào học'
                    : !user
                      ? 'Đăng nhập để đăng ký'
                      : student
                        ? 'Đăng ký học ngay'
                        : 'Dành cho học viên'}{' '}
                {i('arrow')}
              </button>
              {error && !access && <p role="alert">{error}</p>}
              <strong>Khóa học bao gồm</strong>
              <div className="perks7">
                {benefits.map((text, j) => (
                  <div className="row7" key={j}>
                    {i(
                      (['head', 'book', 'quiz', 'monitor'] as const)[j] ||
                        'check',
                    )}
                    {text}
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
        <dialog ref={dialog}>
          {trialMode && trial ? (
            <>
              <small>HỌC THỬ</small>
              <h2>{trial.title}</h2>
              <p>{trial.question}</p>
              {trial.answers.map((text, j) => (
                <button className="answer7" key={j} onClick={() => choose(j)}>
                  {text}
                </button>
              ))}
              <p aria-live="polite">
                {answer >= 0 &&
                  (answer === trial.correctIndex
                    ? 'Chính xác! ' + trial.explanation
                    : 'Chưa đúng. Hãy thử lại.')}
              </p>
            </>
          ) : (
            <>
              <h2>Đăng ký khóa học</h2>
              <p>{c.title}</p>
              <strong>Học phí · {price}</strong>
{!!c.price&&<div style={{background:'#eff8f5',padding:16,borderRadius:18,marginTop:16,textAlign:'left'}}>
<label htmlFor="voucher27">Mã giảm giá</label>
<div style={{display:'flex',gap:8,marginTop:8}}><input id="voucher27" placeholder="Nhập mã voucher" disabled={busy||!!applied||quote?.pending} maxLength={24} style={{minWidth:0,flex:1,border:0,borderRadius:12,padding:12,background:'white',color:'#103e36',outlineColor:'#008568'}} value={voucher} onChange={e=>{setVoucher(e.target.value.toUpperCase());setVoucherError('')}} onKeyDown={e=>{if(e.key==='Enter'&&voucher.trim())void applyVoucher()}}/>
<button style={{background:'#008568',color:'white',padding:'10px 14px',margin:0,borderRadius:12,width:'auto'}} disabled={busy||!!quote?.pending||(!voucher.trim()&&!!quote)} onClick={()=>{if(applied){setVoucher('');void applyVoucher('')}else void applyVoucher()}}>{applied?'Gỡ mã':!quote&&!voucher.trim()?'Kiểm tra giá':'Áp dụng'}</button></div>
{voucherError&&<p role="alert" style={{color:'#bd233e'}}>{voucherError}</p>}
{quote?.pending&&<p>Tiếp tục thanh toán theo giá đã giữ cho đơn đang chờ.</p>}
{quote&&quote.discount>0&&<p style={{color:'#00795f'}}>{quote.voucherCode} · Đã giảm {quote.discount.toLocaleString('vi-VN')} ₫</p>}
{applied&&quote&&quote.voucherCode!==applied&&<small>Ưu đãi tự động có lợi hơn hoặc bằng voucher. Chỉ áp dụng một ưu đãi.</small>}
<p>Thanh toán <b style={{color:'#c9233e'}}>{(quote?.amount??c.price).toLocaleString('vi-VN')} ₫</b></p></div>}
              <p>
                {c.price?'Bạn sẽ được chuyển đến VNPay Sandbox. Chỉ sử dụng thẻ thử nghiệm. Khóa học mở sau khi VNPay xác nhận.':'Xác nhận để ghi danh miễn phí.'}</p>
              <button className="cta7" disabled={busy||!!(c.price&&(!quote||(voucher.trim()&&!applied)))} onClick={enroll}>
                {busy ? 'Đang xử lý…' : c.price?'Thanh toán VNPay Sandbox':'Xác nhận ghi danh'}
              </button>
            </>
          )}
          <button onClick={() => dialog.current?.close()}>Đóng</button>
        </dialog>
      </main>
      <Footer student={student} open={open} />
      {panel &&
        (student && user && !Object.hasOwn(policies, panel) ? (
          <StudentDialog
            key={panel}
            name={panel}
            open={open}
            refresh={check}
            account={user}
            elapsed={elapsed}
          />
        ) : (
          <Panel name={panel} open={open} signedIn={!!user} />
        ))}
    </div>
  );
}
