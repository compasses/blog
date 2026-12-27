---
title: "编译器优化 Part 3：数据流分析方程"
description: ""
pubDate: 2026-12-27
tags: ["编译器", "优化"]
---

这节课延续上一节课，主要是数学理论为主，讲解几个数据流分析方程。分别是：Reach definition、 Avaiable Expression, Live variables。

首先需要厘清数据流分析的基本概念。 每一类数据流分析，都是在 **格（lattice）** 的代数结构的元素上进行运算。格中的元素，代表变量、表达式或者其他程序结构在该过程所有可能执行情形下的抽象性质 —— 它不依赖输入数据的具体取值，通常也不依赖程序实际走哪条控制流路径。特别地：绝大多数数据流分析不会判断条件分支的真假，也就不知道 if 语句会走 then 分支还是 else 分支，也不关心循环会执行多少次。我们给过程里每一种控制流结构、计算结构都关联一个所谓的 **流函数（flow function）**；流函数把这个程序结构的作用，抽象成它对相应格元素产生的变换效果。数据流分析的目的是获得全面的信息，掌握一个程序是如何操作和处理数据的。它不求精确，但优先保证安全，通过保守近似，保证基于它的优化变换不改变原来程序语义。所以也可能会导致一些优化做不了，数据流分析的挑战就在这里，虽然会保守也需要尽可能的激进，最大化的优化代码。

接下来按照课件顺序，从理论出发，主要讲解单调数据流框架，MOP 和不动点，然后是上面提到的三个经典分析流程，最后是工程化实现，为下一节 SSA 优化做准备。


首先看 **Kildall 的数据流方程组**。

对每个基本块 B：

$$
\begin{cases}
out_B = F_B(in_B) \\
in_B = \bigvee_{p \in preds(B)} out_p
\end{cases}
$$

- B：基本块；$in_B$ / $out_B$：块入口 / 出口的抽象状态（格元素，如到达定义集合、常量环境）。
- $F_B$：块 B 的**传递函数**，把块内所有语句的效应作用到入口状态上，得到出口状态。例如 RD 中 $F_B(S) = \mathrm{GEN}_B \cup (S \setminus \mathrm{KILL}_B)$。
- $preds(B)$：能直接跳到 B 的全部前驱块。
- $\bigvee$：格上的 join（最小上界），位向量实现是按位 OR，含义是 “**只要存在一条路径成立**”。AE 则用 meet $\bigwedge$（按位 AND），表示 “**所有路径都必须成立**”。

前向分析沿控制流从前向后传：先收集所有前驱的出口状态，做格合并得到 $in_B$，再用 $F_B$ 算出 $out_B$；对全部基本块反复迭代，直到不再变化，到达**不动点**。
这个就是上节课中常量船舶的分析方程，但是有一定的局限性，例如下面的例子：

```plaintext
// graphviz
digraph Distributivity {
    graph [rankdir=TB, margin=0, pad=0.1, ranksep=0.42, nodesep=0.55, splines=spline,
           outputorder=edgesfirst, bgcolor="transparent", fontname="Arial"];
    node [shape=box, style="rounded,filled", margin="0.16,0.09",
          fontname="Arial", fontsize=10.5, color="#63749b", fillcolor="#f5f7fc",
          fontcolor="#273451", penwidth=1.2];
    edge [color="#596a86", penwidth=1.15, arrowsize=0.65];

    subgraph cluster_problem1 {
        label="Problem 1"; labelloc=t; labeljust=c;
        color="transparent"; margin=16; fontsize=12; fontcolor="#273451";
        p1a [label="X = -1"];
        p1b [label="X = 1"];
        p1j [label="X = join(X, X)\nZ = X * X", fillcolor="#eef8f1", color="#5f8c6c"];
        p1c [label="F(X join X)", shape=plaintext, style="", color="transparent",
             fillcolor="transparent", fontcolor="#52525b"];
        { rank=same; p1a; p1b; }
        p1a -> p1j; p1b -> p1j;
        p1j -> p1c [style=invis];
    }

    subgraph cluster_problem2 {
        label="Problem 2"; labelloc=t; labeljust=c;
        color="transparent"; margin=16; fontsize=12; fontcolor="#273451";
        p2a [label="X = -1\nZ = X * X"];
        p2b [label="X = 1\nZ = X * X"];
        p2j [label="Z = join(Z, Z)", fillcolor="#eef8f1", color="#5f8c6c"];
        p2c [label="F(X) join F(X)", shape=plaintext, style="", color="transparent",
             fillcolor="transparent", fontcolor="#52525b"];
        { rank=same; p2a; p2b; }
        p2a -> p2j; p2b -> p2j;
        p2j -> p2c [style=invis];
    }
}
```
Z 的计算有两条路径，如果用 Kildall 的方程组，Z join的时候有两个路径，最终Z的值是 overdefined。如果 Z 沿着每条路径传播，最终Z 都是 1，这样可以得出Z是常量来。结论就是 F(X) join F(X) 和 F(X join X) 的关系，而两者不是等价的。

要想更好的理论分析，需要引入一个分析框架：

**单调数据流框架（MDF）** ： $MDF=(F,\lor,L)$


<div class="mdf-table">

| 成分 | 含义 |
| --- | --- |
| L | 有界半格（bounded semilattice），即数据流状态集合，带偏序 $\le$，$a\le b$ 表示 b 含有的信息不比 a 少 |
| $\lor$ | join 运算，用于汇合点合并多路信息 |
| F | 传递函数族，要求包含恒等函数 $i(x)=x$，且每个 f 都**单调**：$x\le y \Rightarrow f(x)\le f(y)$ |

</div>


MDF 的实例是 $(G,M)$：$G=(V,E)$ 是 CFG，$M:V\to F$ 给每个块指派传递函数。这里主要是传递函数的单调性要求。

对一条路径 p，把沿途的块传递函数依次合并，得到 F_p；再把各路径的结果合并。这就是 MOP（meet over paths）：图确定路径，顶点带传递函数，格承载沿途的信息。对应平方的问题：
- **不动点算法（先合并再算）**：$F(-1\lor 1)=F(\top)=\top$；
- **MOP（先算再合并）**：$F(-1)\lor F(1)=1\lor 1=1$。

MOP 算法能正确处理 overdefined 问题，而不动点算法不能。$f(x)=x^2$ 单调但不分配，所以朴素常量传播（CP）丢失了 “z 恒为 1” 这个事实。但一般的 MOP 是图灵不可计算的，课程也介绍了相关证明，这里就不展开了。

下面开始讲解三个不动点框架的三个经典分析流程，他们在当代编译器中都有应用。先看 **Reach definition**。

**定义**：定义 d 到达程序点 P，当且仅当存在一条从 d 到 P 的控制流路径，路径中间**没有对同一变量的重定义**。从一个例子开始：
```
BB0: x = 10;     // x0, y0
     y = x + 2;
     goto BB1;
BB1: y = x + y;  // 与回边汇合
     x = x - 1;
     if (x > 2) goto BB1; else goto BB2;
BB2: t = x + y;
     return t;

```

在块的入口处，每个变量是否被定义用一个位向量表示，上述例子中，(x,⊥) 和 （y,⊥），是入口定义，BB0定义了x0 和 y0，BB1 定义了x1 和 y1：

| 块 | RIN | ROUT |
| --- | --- | --- |
| BB0 | $100100 = \{x_e, y_e\}$（入口只有合成定义） | $010010 = \{x_0, y_0\}$ |
| BB1 | $011011 = \{x_0, x_1, y_0, y_1\}$ | $001001 = \{x_1, y_1\}$ |
| BB2 | $001001 = \{x_1, y_1\}$ | $001001$（BB2 没有定义，KILL=GEN=∅） |

$\mathrm{RIN}_B$, $\mathrm{ROUT}_B$, $\mathrm{GEN}_B$ and $\mathrm{KILL}_B$，来表示每一个块的位向量，下面便是可达定义的分析方程：

$$
\begin{aligned}
\mathrm{ROUT}_B &= \mathrm{GEN}_B \lor (\mathrm{RIN}_B \setminus \mathrm{KILL}_B) \\
\mathrm{RIN}_B &= \bigvee_{p \in preds(B)} \mathrm{ROUT}_p
\end{aligned}
$$

其中向量形式：`ROUT = GEN | (RIN & ~KILL)`。

- $\mathrm{GEN}_B$：块内生成的、**能存活到块出口**的定义（块内后面的同名赋值会杀掉前面的）；
- $\mathrm{KILL}_B$：块内被赋值的变量在**块外**的全部旧定义。KILL 抹掉的是定义事实，不是变量本身。

求解算法：
```
auto Changed = true;
while (Changed) {
  Changed = false;
  for (auto BB : all_blocks) {
    auto NR = BitVector{N, 0};
    for (auto Pred : preds(BB)) NR = NR | ROUT[Pred];
    auto RO = GEN[BB] | (NR & ~KILL[BB]);
    if (RIN[BB]  != NR) tie(RIN[BB],  Changed) = (NR, true);
    if (ROUT[BB] != RO) tie(ROUT[BB], Changed) = (RO, true);
  }
}
```

**Available Expressions（可用表达式 AE）**

**定义**：表达式 e 在程序点可用，当且仅当从入口到该点的**每一条路径**上 e 都已计算过，并且此后**没有改写它的任何操作数**。

- 只要有一条路径没算过（或算完又改了操作数），就不可用。
- 用途：全局公共子表达式消除（GCSE）、循环不变量外提的事实依据。

也是从一个例子出发：

<div class="code-columns">

```
BB0: y = x + 2;
     x = a + b;
     x = x + y;
     goto BB1;
BB1: y = x + 2;
     t = x - 1;
     if (y > t) goto BB3; else goto BB2;
BB2: y = x - 1;
     goto BB3;
BB3: t = x + 2;
     if (t > 0) goto BB1; else goto BB4;
BB4: t = a + b;
     return t;
```

```plaintext
// graphviz
digraph CFG {
    graph [rankdir=TB, margin=0, pad=0.1, ranksep=0.38, nodesep=0.7, splines=spline,
           outputorder=edgesfirst, bgcolor="transparent"];
    node [shape=box, style="rounded,filled", margin="0.14,0.08",
          fontname="Arial", fontsize=10.5, color="#63749b", fillcolor="#f5f7fc",
          fontcolor="#273451", penwidth=1.2];
    edge [color="#596a86", penwidth=1.15, arrowsize=0.65];

    b0 [label="BB0", fillcolor="#eef3ff"];
    b1 [label="BB1"];
    b2 [label="BB2"];
    b3 [label="BB3"];
    b4 [label="BB4"];

    b0 -> b1 [weight=12];
    b1 -> b2 [weight=12];
    b1 -> b3 [weight=12];
    b2 -> b3 [weight=12];
    b3 -> b1 [weight=12];
    b3 -> b4 [weight=12];
}
```
</div>

候选集合 {x+2, a+b, x+y, x-1}，

- `a+b` 在 BB0 计算后，a、b 再没被改过，所以 BB1 入口**可用**；
- `x+2` 算完后 `x = a + b` 改写了操作数 x，所以**不可用**。

上述代码的块的 AE 计算过程如下：
<div class="mdf-table">

| 块 | GEN | KILL |
| --- | --- | --- |
| BB0 | `{a+b} 0100` | `{x+2, x+y, x-1} 1011` |
| BB1 | `{x+2, x-1} 1001` | `{x+y} 0010` |
| BB2 | `{x-1} 0001` | `{x+y} 0010` |
| BB3 | `{x+2} 1000` | `∅ 0000` |
| BB4 | `{a+b} 0100` | `∅ 0000` |
</div>

AE 的分析方程：

$$
\begin{aligned}
\mathrm{AVIN}_B &= \bigwedge_{p \in preds(B)} \mathrm{AVOUT}_p \\
\mathrm{AVOUT}_B &= \mathrm{GEN}_B \cup (\mathrm{AVIN}_B \setminus \mathrm{KILL}_B)
\end{aligned}
$$

- $\mathrm{GEN}_B$：块内计算了、并且块内后续没有改写其操作数的表达式；
- $\mathrm{KILL}_B$：本块给某变量赋值，所有以它作操作数的表达式全部失效。

**初始化**（极易记错）：程序入口的 $\mathrm{AVIN}=\emptyset$；**其余块迭代初值取全集（全 1）**。因为 AE 做交集，初值是全集，迭代过程中不断删掉不满足条件的表达式；和 RD/LV 初始化为空集正好相反。

一旦确定以下要素，数据流分析算法就自然确定了：
- 感兴趣的对象，例如可用表达式或到达定义。
- GEN 与 KILL 集合。
- 传递函数。
- 控制流汇合函数：布尔向量上的合取或析取。
- 初始条件。
- 数据流分析的方向。

上面两个分析流程，数据流分析方向都是前向的，从入口到出口。下面看的 LV 是后向的，从出口到入口。

**Live Variables（活跃变量 LV）**：

**定义**：变量 x 在块 B 入口活跃，当且仅当从 B 出发存在一条路径，在 x 被重新定义之前**至少使用一次**当前值。

**方程**（逆向）：

$$
\begin{aligned}
\mathrm{LVOUT}_B &= \bigvee_{s \in succ(B)} \mathrm{LVIN}_s \\
\mathrm{LVIN}_B &= \mathrm{USE}_B \cup (\mathrm{LVOUT}_B \setminus \mathrm{DEF}_B)
\end{aligned}
$$

- $\mathrm{USE}_B$：块内**在读之前没被本块定义过**的变量（先读后写）；
- $\mathrm{DEF}_B$：块内被赋值的变量。
- 从出口向入口逆推：先读后继的 LVIN 做并集得到 LVOUT，再按 USE/DEF 反推 LVIN。
- 课件同样误用 XOR；正确是 AND-NOT。
- **边界注意**：对于没有出口的无限循环，只从 exit 反向遍历会漏掉活跃变量。worklist 需要把带局部 use 的块也纳入处理；或者用出口边界全灭的常规设定加所有块入队。

**用途**：死代码 / 无用赋值消除（限定：仅当指令没有必需副作用、不是 call、volatile、陷阱操作或访存写时才能删）、以及课程后段**寄存器分配**（每个点哪些值需要寄存器）。

一个例子：
```
BB0: x = 10;     // LVIN: x,y,z 均不活跃（入口值在使用前就全被覆盖）
     y = x + 2;
     z = x * y;
     goto BB1;
BB1: y = x - 5;     ①
     x = x - 1;     ②
     return x + y;  ③
```

BB1 block的活跃变量集合分析流程如下：

<div class="lv-table">

| 程序点 | 活跃集合 | 说明 |
| --- | --- | --- |
| ③ `return x+y` 之后（出口） | $\emptyset$ | 没有后继 |
| ③ 之前 | $\{x, y\}$ | `return` 读 x、y |
| ② 之后、③ 之前 | $\{x, y\}$ | 与上行同一位置 |
| ② `x = x - 1` 之前 | $\{x, y\}$ | ② 的右侧要读 x：$\{x\} \cup (\{x, y\} \setminus \{x\}) = \{x, y\}$；旧 x 在这里是最后一次被用 |
| ① `y = x - 5` 之后、② 之前 | $\{x, y\}$ | 同上 |
| ① 之前（BB1 入口） | $\{x\}$ | ① 读 x：$\{x\} \cup (\{x, y\} \setminus \{y\}) = \{x\}$。y 的来值在这里被覆盖，所以死 |

</div>

看入口那一行：**活跃的是 x**，因为从入口往下走：

1. 第一条 `y = x - 5` 就读了 x（旧值）→ 仅凭这一条就够了；
2. 第二条 `x = x - 1` 的**右侧**又读了一次 x（还是旧值）—— 赋值语句的语义是**先读右侧，再写左侧**；
3. 直到 ② 写完之后，旧 x 才 “死”；此时被写入的**新 x**（即 $x - 1$ 的结果）由 ③ `return x + y` 使用，所以**新值又开始活跃**。

换句话说：**变量 x 在 BB1 从头活跃到尾，但前一段活跃的是旧值 $x_0$，后一段活跃的是新值 $x_1$**；② 只是把这两个值的活跃区间切开，并没有让 x “不活跃”。这恰好就是寄存器分配关心的：$x_0$ 与 $x_1$ 不重叠，可以共用同一个寄存器，但两段都各自需要一个寄存器。

用块级 USE / DEF 再验算一遍：

扫描 BB1 的语句，按“**写之前先读**”分：

| 语句 | 读（use） | 写（def） | 该变量之前在本块定义过吗 |
| --- | --- | --- | --- |
| ① `y = x - 5` | x | y | x 没有 → x 进 USE；y 有 |
| ② `x = x - 1` | x | x | x 已读已写 |
| ③ `return x + y` | x, y | — | y 已定义 → 不进 USE |

细化下来看：

```
x = 5;        // 先写
y = x - 5;    // 后读
```

到第一条就先 DEF 了 x，第二条的读用的是**新值**，不是入口带来的旧值 → x 不在 USE 里 → **入口的 x 不活跃**（死）。同样，课件里 y 的来值之所以死，就是因为 ① `y = x - 5` **先写 y**，把入口的旧 y 直接盖掉了 —— 而 y 的新值到 ③ 才用，那是另一段活跃区间（所以表中 ② 之前 y 是活跃的，但入口处 y 不活跃）。

>
> 对比：
>
>
> - `y = x - 5` → y 是 “**先写后读**”，入口旧 y 死；
> - `x = x - 1` → x 是 “**先读后写**”（右侧读），入口旧 x 活。
>
>
> 两条语句长得像，活跃性结论完全相反，差别就在 “读在写前还是写后”。



三个分析流程统一起来看：
<div class="lv-table">

| 分析 | 分析类型 | 方向 | 汇合运算 | 合并对象 | 传递函数 | 内部初值 |
| --- | --- | --- | --- | --- | --- | --- |
| RD 到达定义 | may | 前向 | OR 并集 $\bigvee$ | 前驱 $\mathrm{ROUT}$ | $\mathrm{GEN} \cup (\mathrm{RIN} \setminus \mathrm{KILL})$ | 空集 |
| AE 可用表达式 | must | 前向 | AND 交集 $\bigwedge$ | 前驱 $\mathrm{AVOUT}$ | $\mathrm{GEN} \cup (\mathrm{AVIN} \setminus \mathrm{KILL})$ | 全集（入口 $\mathrm{AVIN}$ 为空） |
| LV 活跃变量 | may | 逆向 | OR 并集 $\bigvee$ | 后继 $\mathrm{LVIN}$ | $\mathrm{USE} \cup (\mathrm{LVOUT} \setminus \mathrm{DEF})$ | 空集 |
</div>

一些启示：
```plaintext
// graphviz
digraph Pipeline {
    graph [rankdir=TB, margin=0, pad=0.12, ranksep=0.5, nodesep=0.55, splines=spline,
           outputorder=edgesfirst, bgcolor="transparent"];
    node [shape=box, style="rounded,filled", margin="0.18,0.10",
          fontname="Arial", fontsize=10.5, color="#63749b", fillcolor="#f5f7fc",
          fontcolor="#273451", penwidth=1.2];
    edge [color="#596a86", penwidth=1.15, arrowsize=0.65];

    t1 [label="Transformation 1"];
    t2 [label="Transformation 2"];
    t3 [label="Transformation 3"];
    a1 [label="Analysis 1", fillcolor="#eef3ff"];
    a2 [label="Analysis 2", fillcolor="#eef3ff"];

    { rank=same; t1; t2; t3; }
    { rank=same; a1; a2; }

    t1 -> t2 [weight=10];
    t2 -> t3 [weight=10];
    a1 -> a2 [weight=10];
    t2 -> a1 [dir=back, weight=10];
    t3 -> a2 [dir=back, weight=10];
}
```

- **分析**：只读 HIR，计算事实，不改 CFG、不改指令（RD/AE/LV 都是纯分析）。
- **变换**：修改 IR，例如替换常量操作数、删除死代码、折叠分支、删除基本块。
- 变换后旧分析结果能否复用，取决于实际改了什么：
  - **只改操作数、不动 CFG**：支配树仍然有效；RD/AE/LV 可能失效；
  - **删除分支、改跳转 / 删块**：CFG 变了，**支配树直接失效，必须重算**。
- LLVM 新 Pass Manager 用 `PreservedAnalyses` 声明保留哪些分析；声明必须与真实修改一致。
- 存储粒度：RD/AE/LV 通常只存每块 IN/OUT，**块内某条指令处的事实**需要从块 IN 重放传递函数，或预先存逐指令环境。

课件最后介绍了 LVN：Local Value Numbering（局部值编号）

一句话概括：**LVN 是在单个基本块内，给 “计算结果等价” 的表达式分配同一个编号，用来消除冗余计算、公共子表达式，也辅助识别常量、拷贝传播。**
重点：**局部 = 只在一个 BB 里面生效，不跨基本块**；跨块的是全局值编号 GVN。

**核心思想**：
```
for (auto I : F.statements) {
    // 1. 把 rhs 的变量换成当前对应的 value number
    renameargs(I.rhs, VarTable);
    // 2. 可选：规范化操作数（比如 +、* 交换左右，支持交换律）
    sortargs(I.rhs);
    // 3. 对规范化后的 rhs 算哈希
    HashVal = hash(I.rhs);

    if (Dag.exists(HashVal)) {
        // 这个表达式之前见过：复用已有的值编号
        VN = Dag.getNum(HashVal);
        VarTable.add(I.lhs, VN);
    } else {
        // 新表达式：加入 DAG，分配新 VN
        VN = AddP(Dag, VarTable, I.lhs, I.rhs);
       /// AddP =>  /*
        {
            Dag.add(hash(P), VN);
            VarTable.add(P, VN);
            return VN + 1;
        }
        */
    }
}
```
两个表达式，如果运算、操作数的值编号完全一样，它们算出的值就相等，不需要重复算。

- 每个值有一个唯一的 `value number`（值编号）；
- 维护一张表：`(运算符, 左值编号, 右值编号) → 对应的 value number`；
- 同时维护变量映射：`变量名 → 当前它代表的值编号`（变量会被赋值覆盖）。

>
> PS：前面这三节课基本上以数学理论为主，可以迅速了解数据流分析的基本原理，为接下来深入了解 LLVM 的工程化实现提供了基础。
