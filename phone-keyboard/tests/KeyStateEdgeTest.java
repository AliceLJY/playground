import com.alice.phonekb.KeyState;
import com.alice.phonekb.Layout;

/**
 * 按键状态机的边界：补在 KeyStateTest 之外，单独一个 main，任何一条不过就非零退出。
 * 跑法（与 CI 里 KeyStateTest 同一套编译）：
 *   javac -encoding UTF-8 -d /tmp/pk src/com/alice/phonekb/Layout.java src/com/alice/phonekb/KeyState.java tests/KeyStateEdgeTest.java
 *   java -cp /tmp/pk KeyStateEdgeTest
 */
public class KeyStateEdgeTest {

    static int fails = 0;

    static void check(boolean ok, String msg) {
        if (!ok) { fails++; System.out.println("FAIL " + msg); }
        else System.out.println("ok   " + msg);
    }

    static Layout.Key key(Iterable<Layout.Key> board, String label) {
        for (Layout.Key k : board) if (k.label.equals(label)) return k;
        throw new IllegalStateException("no key " + label);
    }
    static Layout.Key key(String label) { return key(Layout.keys(), label); }

    static String hex(byte[] r) {
        StringBuilder sb = new StringBuilder();
        for (byte b : r) sb.append(String.format("%02X ", b));
        return sb.toString().trim();
    }

    static final String ZERO = "00 00 00 00 00 00 00 00";

    public static void main(String[] a) {
        Layout.Key shift = key("⇧"), ctrl = key("ctrl"), alt = key("⌥"), cmd = key("⌘");

        // 1. 没按住的手指抬起、按到键盘外（null）都不该动状态，尤其不能把锁住的 ⇧ 清掉
        KeyState s = new KeyState();
        s.down(0, null);
        check(hex(s.report()).equals(ZERO) && !s.shiftActive(), "按到空白处（null）不留任何状态");
        s.down(0, shift); s.up(0);
        s.up(5);
        check(s.latched() == Layout.MOD_SHIFT, "一根没按任何键的手指抬起，锁住的 ⇧ 还在");
        s.down(1, key("a"));
        check(hex(s.report()).equals("02 00 04 00 00 00 00 00"), "随后按 a 仍是 Shift+a → " + hex(s.report()));
        s.up(1);

        // 2. clear()（断开或切后台时用）：按住的键和锁一起清空
        s = new KeyState();
        s.down(0, shift); s.up(0);
        s.down(1, key("q")); s.down(2, cmd);
        s.clear();
        check(hex(s.report()).equals(ZERO) && s.latched() == 0 && !s.shiftActive() && !s.isHeld(key("q")), "clear() 之后报告全 0、无锁");

        // 3. 主键盘的 1 和数字键区的 1 同时按：报告里只出现一次 0x1E；松开一个仍按着，两个都松才归零
        s = new KeyState();
        Layout.Key np1 = key(Layout.NUMPAD.keys(), "1");
        s.down(0, key("1")); s.down(1, np1);
        check(hex(s.report()).equals("00 00 1E 00 00 00 00 00"), "两个 1 同按只报一次 → " + hex(s.report()));
        s.up(0);
        check(hex(s.report()).equals("00 00 1E 00 00 00 00 00"), "松开主键盘 1，数字键区的 1 还按着");
        s.up(1);
        check(hex(s.report()).equals(ZERO), "两个都松开归零");

        // 4. 恰好 6 个普通键不触发 rollover；手指按住的修饰键不占 6 个位置
        s = new KeyState();
        s.down(9, shift);
        String[] six = {"a", "s", "d", "f", "g", "h"};
        for (int i = 0; i < six.length; i++) s.down(i, key(six[i]));
        check(hex(s.report()).equals("02 00 04 16 07 09 0A 0B"), "按住 ⇧ + 6 键 → 按按下顺序全报 " + hex(s.report()));
        s.down(6, key("j"));
        check(hex(s.report()).equals("02 00 01 01 01 01 01 01"), "第 7 个键 → rollover，修饰位照发 " + hex(s.report()));

        // 5. 两个修饰键各点一下：都锁上，按下普通键时一起带上；用完一起清
        s = new KeyState();
        s.down(0, ctrl); s.up(0); s.down(0, alt); s.up(0);
        check(s.report()[0] == 0, "只锁修饰键、没按普通键时不发修饰位");
        s.down(1, key("z"));
        check(hex(s.report()).equals("05 00 1D 00 00 00 00 00"), "锁 ctrl+⌥ 后按 z → " + hex(s.report()));
        s.up(1);
        check(s.latched() == 0 && hex(s.report()).equals(ZERO), "z 松开后两个锁都清掉");

        // 6. 同一根手指按住的修饰键松开：不清锁（修饰键自己不算「用过一次」）
        s = new KeyState();
        s.down(0, shift); s.up(0);
        s.down(1, cmd); s.up(1); s.down(1, cmd); s.up(1);
        check(s.latched() == Layout.MOD_SHIFT, "⌘ 点两下（锁上又取消）不影响已锁的 ⇧");

        // 7. 【疑似问题，钉住现状】锁住 ⇧ 后点快捷键「复制」/「中/英」：锁住的 ⇧ 也被带上。
        //    KeyState.modifiers() 的注释说锁住的修饰键「只在有普通键按下时才带上」，但判断写的是「不是修饰键」，
        //    组合键（KIND_COMBO）也算了进去：复制发成 ⌘⇧C、中/英发成 Ctrl+Shift+Space。
        //    修好后这两条会报「像是修好了」，请改成正向断言（⌘C = 08、Ctrl+Space = 01）。
        for (String[] c : new String[][]{{"复制", "08", "0A", "06"}, {"中/英", "01", "03", "2C"}}) {
            Layout.Key combo = c[0].equals("复制") ? key(Layout.TOOLS.keys(), c[0]) : key(c[0]);
            s = new KeyState();
            s.down(0, shift); s.up(0);
            s.down(1, combo);
            String mod = String.format("%02X", s.report()[0]), use = String.format("%02X", s.report()[2]);
            if (mod.equals(c[1])) check(false, "[钉住] 锁 ⇧ 后点" + c[0] + " 只发 " + c[1] + "：问题像是修好了，请把这条改成正向断言");
            else check(mod.equals(c[2]) && use.equals(c[3]), "[钉住] 锁 ⇧ 后点" + c[0] + " 仍多带 Shift（修饰位 " + mod + "，键 " + use + "；应为 " + c[1] + "）");
            s.up(1);
        }

        System.out.println(fails == 0 ? "ALL PASS" : fails + " FAILED");
        System.exit(fails == 0 ? 0 : 1);
    }
}
