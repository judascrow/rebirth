import React, { useState } from 'react';
import {
  Award,
  BookOpen,
  Building2,
  Castle,
  Compass,
  Landmark,
  Layers,
  Sprout,
  X,
} from 'lucide-react';
import type { MapId } from '../../shared/types';
import { EXPANSION_PLACEMENT_RULES_TH } from '../../shared/expansionBonuses';

interface RulesModalProps {
  isOpen: boolean;
  defaultMap?: MapId;
  onClose: () => void;
}

export const RulesModal: React.FC<RulesModalProps> = ({
  isOpen,
  defaultMap = 'scotland',
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'core' | MapId>(
    defaultMap === 'scotland' ? 'core' : defaultMap
  );

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="คู่มือกติกาเกม Rebirth">
      <div className="modal-dialog">
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <BookOpen size={22} color="var(--emerald)" />
            <div>
              <h2 style={{ fontSize: '1.18rem', fontWeight: 700 }}>คู่มือกติกาเกม Rebirth — ฟื้นฟูแผ่นดิน</h2>
              <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
                กติกาหลัก การคิดคะแนน และกติกาเฉพาะแผนที่
              </p>
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="ปิดหน้าต่าง">
            <X size={20} />
          </button>
        </div>

        <div className="modal-body">
          <div className="mode-tabs" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(100px, 1fr))' }}>
            <button
              type="button"
              className={`mode-tab ${activeTab === 'core' ? 'active' : ''}`}
              onClick={() => setActiveTab('core')}
            >
              กติกาหลัก & การคิดคะแนน
            </button>
            <button
              type="button"
              className={`mode-tab ${activeTab === 'scotland' ? 'active' : ''}`}
              onClick={() => setActiveTab('scotland')}
            >
              แผนที่สกอตแลนด์
            </button>
            <button
              type="button"
              className={`mode-tab ${activeTab === 'ireland' ? 'active' : ''}`}
              onClick={() => setActiveTab('ireland')}
            >
              แผนที่ไอร์แลนด์
            </button>
            {(['thailand', 'iceland', 'dubai'] as const).map((mapId) => (
              <button key={mapId} type="button"
                className={`mode-tab ${activeTab === mapId ? 'active' : ''}`}
                onClick={() => setActiveTab(mapId)}>
                {mapId === 'thailand' ? 'แผนที่ไทย' : mapId === 'iceland' ? 'แผนที่ไอซ์แลนด์' : 'แผนที่ดูไบ'}
              </button>
            ))}
          </div>

          {activeTab === 'dubai' && (
            <div className="rule-box">
              <h4>ดูไบ · มหานครกลางทะเลทราย</h4>
              <p><strong>{EXPANSION_PLACEMENT_RULES_TH.dubai}</strong></p>
              <p>วางเหมืองแร่หรือบ่อน้ำมันในพื้นที่ชนิดเดียวกันหรือช่องทะเลทรายว่าง แล้วรับคะแนนตามขนาดกลุ่มของคุณที่เชื่อมกัน ท่าเรือริมขอบ 8 แห่งให้เพิ่ม 1 คะแนนเมื่อวางไทล์</p>
              <p>วางอาคารในเขตก่อสร้าง เมื่อครบทุกช่องระบบจะจัดอันดับตามอิทธิพลของอาคาร เขต 4 ช่องให้ 12 / 8 / 5 คะแนน หรือ 25 คะแนนหากครองเดี่ยว</p>
              <p>ภารกิจลับของดูไบเน้นการผลิต การก่อสร้าง และการส่งออก หากคะแนนรวมเท่ากัน ผู้ที่ครองป้อมมากกว่าจะชนะ</p>
            </div>
          )}

          {(activeTab === 'thailand' || activeTab === 'iceland') && (
            <div className="rule-box">
              <h4>{activeTab === 'thailand' ? 'ลุ่มน้ำเจ้าพระยา' : 'วงแหวนภูเขาไฟ'}</h4>
              <p><strong>{EXPANSION_PLACEMENT_RULES_TH[activeTab]}</strong></p>
              {activeTab === 'thailand' ? (
                <p>แม่น้ำแบ่งกระดานเป็นสองฝั่ง มีจุดข้ามสามแห่งที่วางไทล์ฟาร์มได้ เมื่อครองจุดข้ามและช่องตรงข้ามทั้งสองฝั่งด้วยไทล์ของคุณรับ +4 คะแนน</p>
              ) : (
                <p>เขตภูเขาไฟกลางเกาะวางไทล์ไม่ได้ ต้องต่อเครือข่ายอ้อมไปทางเหนือหรือใต้เพื่อเชื่อมแหล่งพลังงานสองฝั่ง</p>
              )}
              <p>ท่าเรือ 8 แห่งอยู่ตามขอบชายฝั่ง วางไทล์ตามชนิดทรัพยากรของช่องรับ +1 คะแนน ภารกิจท่าเรือต้องครอง 3 หรือ 5 แห่ง จุดข้ามแม่น้ำและสถานีความร้อนมีสัญลักษณ์และโบนัสของตนเอง</p>
              <p>เริ่มด้วยภารกิจลับหนึ่งใบ และรับเพิ่มเมื่ออ้างสิทธิ์วิหาร ตอนจบเกมผู้ที่คะแนนเสมอกันและครองป้อมมากกว่าจะชนะ หากยังเท่ากันจะชนะร่วมกัน</p>
            </div>
          )}

          {activeTab === 'core' && (
            <div className="rules-grid">
              <div className="rule-box">
                <h4>
                  <Layers size={18} /> 1. จำนวนแผ่นกระเบื้อง & การเตรียมกระดาน
                </h4>
                <ul>
                  <li>
                    <strong>ชุดแผ่นเต็ม (36 แผ่น/คน):</strong> ฟาร์มอาหาร 12 แผ่น, ฟาร์มพลังงาน 12 แผ่น,
                    นิคมเมือง 12 แผ่น (ค่าอิทธิพล 1, 2, 3, 4 อย่างละ 3 แผ่น)
                  </li>
                  <li>
                    <strong>เกม 3–4 คน:</strong> ตัดฟาร์มอาหาร 3, ฟาร์มพลังงาน 3, เมืองค่า 2/3/4 อย่างละ 1
                    (เหลือ <strong>27 แผ่น/คน</strong>)
                  </li>
                  <li>
                    <strong>เกม 2 คน:</strong> สุ่มนำแผ่นออกอย่างลับ 2 แผ่น (เหลือ{' '}
                    <strong>34 แผ่น/คน</strong>)
                  </li>
                  <li>
                    <strong>พื้นที่ปิด (2–3 คน):</strong> ช่องขอบกระดานที่ระบุจะถูกปิดด้วยหินมอส (วางไม่ได้)
                  </li>
                </ul>
              </div>

              <div className="rule-box">
                <h4>
                  <Compass size={18} /> 2. ลำดับเทิร์นและการวางแผ่น
                </h4>
                <ul>
                  <li>ผู้เล่นถือแผ่นในมือครั้งละ 1 แผ่น (คนอื่นมองไม่เห็น)</li>
                  <li>
                    <strong>ฟาร์มอาหาร:</strong> วางได้เฉพาะช่องฟาร์มอาหาร หรือช่องทุ่งหญ้าว่าง
                  </li>
                  <li>
                    <strong>ฟาร์มพลังงาน:</strong> วางได้เฉพาะช่องฟาร์มพลังงาน หรือช่องทุ่งหญ้าว่าง
                  </li>
                  <li>
                    <strong>นิคมเมือง (ค่า 1–4):</strong> วางได้เฉพาะช่องนิคมเมืองที่ยังว่างอยู่
                  </li>
                  <li>เมื่อวางและคิดคะแนนเสร็จ จะจั่วแผ่นใหม่ 1 แผ่น เกมจบเมื่อทุกคนวางหมดมือ</li>
                </ul>
              </div>

              <div className="rule-box">
                <h4>
                  <Sprout size={18} /> 3. การคิดคะแนนฟาร์ม & ท่าเรือ
                </h4>
                <ul>
                  <li>
                    เมื่อวางฟาร์ม จะนับจำนวนแผ่นฟาร์ม<strong>ชนิดเดียวกัน ของตระกูลเดียวกัน</strong>
                    ที่เชื่อมต่อติดกันเป็นกลุ่มก้อน ได้ <strong>+1 แต้มต่อแผ่น</strong> ในกลุ่มนั้นทันที
                  </li>
                  <li>
                    หากช่องที่วางเป็น<strong>ท่าเรือ</strong> หรือ{' '}
                    <strong>ฟาร์มนอกชายฝั่ง (ไอร์แลนด์)</strong> รับโบนัสทันทีอีก <strong>+1 แต้ม</strong>
                  </li>
                </ul>
              </div>

              <div className="rule-box">
                <h4>
                  <Building2 size={18} /> 4. นิคมเมือง & กฎการเสมอ
                </h4>
                <ul>
                  <li>นิคมเมืองจะคิดคะแนนทันทีเมื่อช่องทั้งหมดในกลุ่มเมืองนั้นถูกวางจนเต็ม:</li>
                  <li>
                    <strong>เมือง 1 ช่อง:</strong> ได้แต้มเท่าค่าอิทธิพลบนแผ่น (1–4)
                  </li>
                  <li>
                    <strong>เมือง 2 ช่อง:</strong> อันดับ 1 ได้ 5, อันดับ 2 ได้ 3 (ยึดเดี่ยวคนเดียวได้{' '}
                    <strong>8</strong>)
                  </li>
                  <li>
                    <strong>เมือง 3 ช่อง:</strong> อันดับ 1 ได้ 8, อันดับ 2 ได้ 5 (ยึดเดี่ยวคนเดียวได้{' '}
                    <strong>13</strong>)
                  </li>
                  <li>
                    <strong>เมือง 4 ช่อง (ไอร์แลนด์):</strong> 12 / 8 / 5 (ยึดเดี่ยวคนเดียวได้{' '}
                    <strong>25</strong>)
                  </li>
                  <li>
                    <strong>กรณีอิทธิพลเท่ากัน:</strong> ผู้เล่นที่วางแผ่นปิดเมืองเป็นคนสุดท้ายจะ{' '}
                    <strong>แพ้เสมอก่อน</strong> ส่วนผู้เล่นอื่นที่เสมอกันเรียงตามเข็มนาฬิกาจากผู้ปิดเมือง
                  </li>
                </ul>
              </div>

              <div className="rule-box" style={{ gridColumn: '1 / -1' }}>
                <h4>
                  <Castle size={18} /> 5. การยึดครองปราสาท (5 แต้มต่อปราสาทตอนจบเกม)
                </h4>
                <p>
                  สิทธิ์ครอบครองปราสาทแต่ละแห่งเปลี่ยนมือได้ตลอดเวลา ผู้ที่วางแผ่นประชิดปราสาทมากที่สุด
                  (รวมทุกชนิด) จะเป็นผู้ควบคุมปราสาทนั้น:
                </p>
                <ul>
                  <li>
                    <strong>ตัวตัดสินเสมอที่ 1:</strong> นับเฉพาะแผ่น<strong>ฟาร์ม</strong>ที่วางติดปราสาท ใครมากกว่าชนะ
                  </li>
                  <li>
                    <strong>ตัวตัดสินเสมอที่ 2:</strong> หากยังเท่ากัน ผู้เล่นที่เพิ่งวางแผ่นในเทิร์นนี้{' '}
                    <strong>แพ้เสมอ</strong> (สิทธิ์จึงอยู่ที่คู่แข่งหรือผู้ครองเดิม)
                  </li>
                </ul>
              </div>
            </div>
          )}

          {activeTab === 'scotland' && (
            <div className="rules-grid">
              <div className="rule-box">
                <h4>
                  <Landmark size={18} /> มหาวิหาร & ภารกิจลับ
                </h4>
                <ul>
                  <li>แผนที่สกอตแลนด์มี <strong>มหาวิหาร 8 แห่ง</strong> และ <strong>ปราสาท 8 แห่ง</strong></li>
                  <li>
                    เมื่อผู้เล่นวางแผ่นติดมหาวิหารที่ยังไม่มีใครครอบครอง (เป็นคนแรก) จะได้รับสิทธิ์จั่ว{' '}
                    <strong>การ์ดภารกิจลับ 1 ใบ</strong>
                  </li>
                  <li>
                    ภารกิจลับจะถูกเก็บเป็นความลับจากคู่แข่งจนกว่าเกมจะจบ และให้แต้มโบนัสหากทำเงื่อนไขสำเร็จ
                  </li>
                </ul>
              </div>

              <div className="rule-box">
                <h4>
                  <Award size={18} /> พื้นที่ท่าเรือ & การตัดสินเสมอกันจบเกม
                </h4>
                <ul>
                  <li>ช่องที่มีสัญลักษณ์ท่าเรือให้ <strong>+1 แต้มทันที</strong> เมื่อวางแผ่นลงไป</li>
                  <li>ในเกม 2–3 คน มีพื้นที่ขอบ 32 ช่องถูกปิดด้วยหินมอส</li>
                  <li>
                    <strong>ตัวตัดสินเสมอเมื่อคะแนนรวมเท่ากัน:</strong>
                    <ol style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                      <li>ผู้ครอบครอง <strong>ปราสาทเอดินบะระ</strong></li>
                      <li>ผู้ครอบครอง <strong>ปราสาทสเตอร์ลิง</strong></li>
                      <li>ผู้ที่ครอบครองจำนวนปราสาททั้งหมดมากกว่า</li>
                      <li>หากยังเท่ากัน ถือว่า <strong>ชนะร่วมกัน</strong></li>
                    </ol>
                  </li>
                </ul>
              </div>
            </div>
          )}

          {activeTab === 'ireland' && (
            <div className="rules-grid">
              <div className="rule-box">
                <h4>
                  <Award size={18} /> ภารกิจสาธารณะ 8 ใบ
                </h4>
                <ul>
                  <li>เริ่มเกมจะสุ่มเปิด <strong>ภารกิจสาธารณะ 8 ใบ</strong> วางกลางกระดานให้ทุกคนเห็น</li>
                  <li>
                    ผู้เล่นที่ทำเงื่อนไขสำเร็จเป็น<strong>คนแรก</strong>จะคว้าช่องอันดับ 1 (ได้{' '}
                    <strong>6–8 แต้ม</strong>) ทันที
                  </li>
                  <li>
                    ผู้เล่นคนอื่นที่ทำสำเร็จตามหลังจะได้ช่องอันดับ 2 (<strong>3–4 แต้ม</strong>) —
                    สามารถมีผู้ได้อันดับ 2 หลายคน
                  </li>
                </ul>
              </div>

              <div className="rule-box">
                <h4>
                  <Landmark size={18} /> หอคอยกลม & เนินเขาทารา
                </h4>
                <ul>
                  <li>
                    วางแผ่นติด<strong>หอคอยกลม</strong>เป็นคนแรก รับโทเคนโบนัสของหอคอยนั้นทันที:
                    อาจเป็นแต้มทันที, <strong>เทิร์นพิเศษ (วางต่ออีก 1 ตา!)</strong>, หรือแต้มโบนัสจบเกม
                  </li>
                  <li>
                    มี<strong>ฟาร์มนอกชายฝั่ง (+1 แต้มทันที)</strong> และนิคมเมืองขนาดใหญ่{' '}
                    <strong>4 ช่อง (สูงสุด 25 แต้ม)</strong>
                  </li>
                  <li>
                    <strong>ตัวตัดสินเสมอเมื่อคะแนนรวมเท่ากัน:</strong>
                    <ol style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                      <li>ผู้ครอบครอง <strong>ปราสาทบลาร์นีย์</strong></li>
                      <li>ผู้ที่มีแผ่นประชิด<strong>เนินเขาทารา</strong>มากกว่า</li>
                      <li>ผู้ที่ครอบครองจำนวนปราสาททั้งหมดมากกว่า</li>
                      <li>หากยังเท่ากัน ถือว่า <strong>ชนะร่วมกัน</strong></li>
                    </ol>
                  </li>
                </ul>
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            เข้าใจกติกาแล้ว
          </button>
        </div>
      </div>
    </div>
  );
};
